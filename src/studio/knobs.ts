// Shared by the two studio pages (ascii-studio.html, audio-studio.html): what a scene is + short knob makers.

import type { Knob } from '../ascii/tune'

export type Mounted = { stop: () => void; actions?: Record<string, () => unknown> }

export type Scene = {
  id: string // key in src/ascii/final.json
  name: string
  where: string // where the app shows it
  note: string
  settings: object // live settings object (the studio changes it directly)
  knobs: Knob[]
  /** start the animation on `canvas`; `stage` = the virtual screen (for mock elements) */
  /** call `changed` when the picture itself changed a setting (e.g. a dragged line) */
  mount: (canvas: HTMLCanvasElement, stage: HTMLElement, changed?: () => void) => Mounted
}

export const n = (key: string, label: string, min: number, max: number, step: number, hint?: string): Knob =>
  ({ key, label, kind: 'number', min, max, step, hint })
export const pair = (key: string, label: string, min: number, max: number, step: number, hint?: string): Knob =>
  ({ key, label, kind: 'pair', min, max, step, hint })
export const color = (key: string, label: string, hint?: string): Knob => ({ key, label, kind: 'color', hint })
/** put knobs into a studio folder (group) */
export const grp = (group: string, ...knobs: Knob[]): Knob[] => knobs.map((k) => ({ ...k, group }))
