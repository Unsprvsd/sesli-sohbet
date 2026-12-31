// TOMBALA LOOK — the settings of the game screen (src/components/TombalaRoom.tsx). The screen is
// normal page elements, so the settings go to the styles as CSS variables (`tombalaVars`).
// Studio: "tombala (cards + bag)" shows the real screen with three bots.

import { applyFinal } from '../tune'

export const TOMBALA = {
  // first, second, third card (the okey colours)
  card1: '#1e9bff',
  card2: '#ff2b2b',
  card3: '#ffd21a',
  pale: 0.45, // 0 = pure, 1 = grey
  bright: 0.92,
  // the card
  tint: 'fields', // plain (grey) / lines / fields (empty fields in colour, like a paper card) / full
  tintBright: 0.6, // how strong the colour of the card is (lines + empty fields)
  field: 40, // height of a field (px)
  number: 17, // size of the numbers (px)
  lines: 0.23, // the lines of the menu
  empty: 0.1, // slanted lines in the empty fields
  // the counter on a marked number
  counter: 28, // size (px)
  shape: 'round', // round / square / ring
  fullRow: true, // a full row is filled completely
  shine: 14, // white light round a full row (px), 0 = only the line
  // the drawn number
  ball: 104,
  ballNumber: 44,
  // the 90 numbers
  board: 12,
  notOut: 0.29, // brightness of the numbers still in the bag
  // the knock
  volume: 0.5,
  pitch: 0.9,
}
applyFinal(TOMBALA, 'tombala')

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0)
const GREY = [180, 180, 184]
const ink = (hex: string) => `rgb(${rgb(hex).map((v, i) => Math.min(255, Math.round((v + (GREY[i] - v) * TOMBALA.pale) * TOMBALA.bright))).join()})`
export const tombalaInks = () => [TOMBALA.card1, TOMBALA.card2, TOMBALA.card3].map(ink)

export function tombalaVars(): Record<string, string> {
  // (the counters keep the full colour)
  const T = TOMBALA, white = (a: number) => `rgba(255,255,255,${a})`
  return {
    '--tm-tint': `${T.tintBright * 100}%`,
    '--tm-field': `${T.field}px`,
    '--tm-number': `${T.number}px`,
    '--tm-lines': white(T.lines),
    '--tm-empty': white(T.empty),
    '--tm-counter': `${T.counter}px`,
    '--tm-shine': `${T.shine}px`,
    '--tm-ball': `${T.ball}px`,
    '--tm-ball-number': `${T.ballNumber}px`,
    '--tm-board': `${T.board}px`,
    '--tm-not-out': white(T.notOut),
  }
}
