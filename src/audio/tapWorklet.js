// Hands the mic's sound to the page in small blocks (1024 samples), for the snap finder.
class Tap extends AudioWorkletProcessor {
  constructor() {
    super()
    this.block = new Float32Array(1024)
    this.at = 0
    this.on = true
    this.port.onmessage = () => (this.on = false)
  }
  process(inputs) {
    const x = inputs[0][0]
    if (x) {
      this.block.set(x, this.at)
      this.at += x.length
      if (this.at >= 1024) {
        this.port.postMessage(this.block.slice())
        this.at = 0
      }
    }
    return this.on
  }
}
registerProcessor('tap', Tap)
