// Small shared visual pieces of the "clean lines" design.

/** App name. */
export const APP_NAME = 'Unsprvsd-Chat'

/** App logo in the style of figlet "Calvin S": UNSPRVSD-CHAT (own N, R, D: clean lines, no extra branches; R leg straight down from the middle of the bowl, so it is not an A). */
export const LOGO_SMALL = String.raw`╦ ╦╦╗ ╦╔═╗╔═╗╦═╗╦  ╦╔═╗╦═╗  ╔═╗╦ ╦╔═╗╔╦╗
║ ║║╚╗║╚═╗╠═╝╠╦╝╚╗╔╝╚═╗║ ║──║  ╠═╣╠═╣ ║
╚═╝╩ ╚╝╚═╝╩  ╩║  ╚╝ ╚═╝╩═╝  ╚═╝╩ ╩╩ ╩ ╩`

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
