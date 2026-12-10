// Small shared visual pieces of the "clean lines" design.

/** App name. */
export const APP_NAME = 'Unsprvsd-Chat'

/** App logo in the style of figlet "Calvin S": UNSPRVSD-CHAT (own N, D: clean lines, no extra branches; R = the standard one). */
export const LOGO_SMALL = String.raw`╦ ╦╦╗ ╦╔═╗╔═╗╦═╗╦  ╦╔═╗╦═╗  ╔═╗╦ ╦╔═╗╔╦╗
║ ║║╚╗║╚═╗╠═╝╠╦╝╚╗╔╝╚═╗║ ║──║  ╠═╣╠═╣ ║
╚═╝╩ ╚╝╚═╝╩  ╩╚═ ╚╝ ╚═╝╩═╝  ╚═╝╩ ╩╩ ╩ ╩`

/** Small white crown for the server admin. */
export function Crown() {
  return (
    <svg className="crown" viewBox="0 0 10 8" role="img" aria-label="admin">
      <title>Admin</title>
      <path d="M1 7.5V2l2.5 2.5L5 .5l1.5 4L9 2v5.5z" />
    </svg>
  )
}

/** Small speaker icon for voice rooms (white, takes the text colour). */
export function Speaker() {
  return (
    <svg className="speaker" viewBox="0 0 13 11" aria-hidden="true">
      <path d="M1 3.5h2.5L7 .8v9.4L3.5 7.5H1z" stroke="none" />
      <path d="M9 3.3a3 3 0 0 1 0 4.4M10.8 1.6a5.5 5.5 0 0 1 0 7.8" fill="none" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

/** Small thin-line fish for the aquarium environment (same size as the speaker). */
/** two cards, for the Games section */
export function CardsIcon() {
  return (
    <svg className="speaker" viewBox="0 0 13 11" aria-hidden="true">
      <rect x="1.2" y="2.2" width="5.4" height="7.6" rx="0.8" fill="none" strokeWidth="1.1" transform="rotate(-12 3.9 6)" />
      <rect x="5.8" y="1.4" width="5.4" height="7.6" rx="0.8" fill="none" strokeWidth="1.1" transform="rotate(10 8.5 5.2)" />
    </svg>
  )
}

export function FishIcon() {
  return (
    <svg className="speaker" viewBox="0 0 13 11" aria-hidden="true">
      <path
        d="M1.2 5.5c1.8-2.6 5.4-2.6 7.4 0c-2 2.6-5.6 2.6-7.4 0zM8.6 5.5l3.2-2.4v4.8z"
        fill="none"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** a thin-line ant for the ant farm */
export function AntIcon() {
  return (
    <svg className="speaker" viewBox="0 0 13 11" aria-hidden="true">
      <ellipse cx="2.6" cy="5.5" rx="1.8" ry="1.3" fill="none" strokeWidth="1.1" />
      <circle cx="5.7" cy="5.5" r="0.9" fill="none" strokeWidth="1.1" />
      <circle cx="8.3" cy="5.5" r="1.2" fill="none" strokeWidth="1.1" />
      <path d="M5.4 5.5L4.4 2.8M5.7 5.5v-3M6 5.5L7 2.8M5.4 5.6L4.4 8.4M5.7 5.6v3M6 5.6L7 8.4M9 4.4l2-1.6M9 6.6l2 1.6" fill="none" strokeWidth="0.8" strokeLinecap="round" />
    </svg>
  )
}

/** Small X (same size as the speaker), shown in red to leave a room. */
export function LeaveX() {
  return (
    <svg className="leave-x" viewBox="0 0 11 11" aria-hidden="true">
      <path d="M1.5 1.5l8 8M9.5 1.5l-8 8" fill="none" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

/** 4 vertical volume bars; they move (CSS animation) while `on`. */
export function Meter({ on }: { on: boolean }) {
  return (
    <span className={`meter ${on ? 'on' : ''}`} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}

/** Three seagulls (shop: seagull flock). White lines, take the text colour. */
export function Birds() {
  return (
    <svg className="birds" viewBox="0 0 28 14" aria-hidden="true">
      <path d="M1 9q2.5-3.5 5 0q2.5-3.5 5 0M12 5q2-2.8 4 0q2-2.8 4 0M19.8 10q1.6-2.2 3.2 0q1.6-2.2 3.2 0" />
    </svg>
  )
}
