// "export" on the audio studio page: saves the sound as it is now (cut, not Final) as a WAV file.

import { renderCut, type SoundName } from '../sounds/play'

/** samples -> 16-bit mono WAV */
function toWav(x: Float32Array, rate = 44100): Blob {
  const v = new DataView(new ArrayBuffer(44 + x.length * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + x.length * 2, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, x.length * 2, true)
  x.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true))
  return new Blob([v.buffer], { type: 'audio/wav' })
}

type Picker = (o: object) => Promise<{ name: string; createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }>

/** asks where to save (Chrome / Edge); other browsers put it into Downloads. Returns what happened. */
export async function exportWav(name: SoundName): Promise<string> {
  const d = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  const file = `${name}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.wav`
  const sound = renderCut(name).then((x) => toWav(x)) // the sound at the moment of the click
  sound.catch(() => {})
  const pick = (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker
  try {
    if (pick) {
      const to = await pick.call(window, { suggestedName: file, types: [{ description: 'WAV sound', accept: { 'audio/wav': ['.wav'] } }] })
      const out = await to.createWritable()
      await out.write(await sound)
      await out.close()
      return `exported: ${to.name} (Final not changed)`
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(await sound)
    a.download = file
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
    return `exported to Downloads: ${file} (Final not changed)`
  } catch (e) {
    return (e as Error).name === 'AbortError' ? 'export cancelled' : `could not export: ${String(e)}`
  }
}
