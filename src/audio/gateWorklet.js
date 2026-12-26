// Noise gate (runs on the browser's audio thread): silence while nobody talks.
// Opens fast, waits a bit, closes slowly. The sound is 10 ms late, so the gate is already
// open when the first letter of a word arrives.
class Gate extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    // dB; at the lowest value the gate is always open
    return [{ name: 'threshold', defaultValue: -50, minValue: -70, maxValue: 0, automationRate: 'k-rate' }]
  }
  constructor() {
    super()
    this.late = new Float32Array(Math.round(sampleRate * 0.01))
    this.at = 0
    this.power = 0
    this.hold = 0
    this.gain = 0
    this.up = 1 / (sampleRate * 0.005)
    this.down = 1 / (sampleRate * 0.12)
  }
  process(inputs, outputs, params) {
    const input = inputs[0][0]
    const out = outputs[0][0]
    if (!out) return true
    const n = out.length
    let sum = 0
    if (input) for (let i = 0; i < n; i++) sum += input[i] * input[i]
    this.power += (sum / n - this.power) * 0.35
    const db = 10 * Math.log10(this.power + 1e-12)
    const threshold = params.threshold[0]
    // once open it stays open down to 6 dB lower: no flutter at the edge
    if (threshold <= -70 || db > threshold || (this.hold > 0 && db > threshold - 6)) this.hold = sampleRate * 0.3
    else this.hold = Math.max(0, this.hold - n)
    const open = this.hold > 0
    for (let i = 0; i < n; i++) {
      this.gain = open ? Math.min(1, this.gain + this.up) : Math.max(0, this.gain - this.down)
      out[i] = this.late[this.at] * this.gain
      this.late[this.at] = input ? input[i] : 0
      this.at = (this.at + 1) % this.late.length
    }
    return true
  }
}
registerProcessor('voice-gate', Gate)
