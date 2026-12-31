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

/** A sprout (shop: tree seed). */
export function Sprout() {
  return (
    <svg className="sprout" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 14.5h12M8 14.5V7M8 8.5C8 5 5.5 3.5 2.5 3.5C2.5 6.5 4.5 8.5 8 8.5M8 7C8 4 10 2 13.5 2C13.5 5 11.5 7 8 7" />
    </svg>
  )
}

/** thin-line icons of the settings window */
const SETTING_ICONS = {
  /** two fingers and sparks */
  snap: 'M4 14.5V10l4-3.5M8.5 14.5V11L11 8M8 1.5v2.5M3.5 3l1.6 1.9M12.5 3l-1.6 1.9',
  // microphone
  mic: 'M8 1.5a2.2 2.2 0 0 1 2.2 2.2v3.6a2.2 2.2 0 0 1-4.4 0V3.7A2.2 2.2 0 0 1 8 1.5zM3.5 7.2a4.5 4.5 0 0 0 9 0M8 11.7v2.8M5.5 14.5h5',
  // the same, crossed out
  micOff: 'M8 1.5a2.2 2.2 0 0 1 2.2 2.2v3.6a2.2 2.2 0 0 1-4.4 0V3.7A2.2 2.2 0 0 1 8 1.5zM3.5 7.2a4.5 4.5 0 0 0 9 0M8 11.7v2.8M5.5 14.5h5M2 2l12 12',
  // a wild wave that becomes calm
  noise: 'M1 8h1l1-5 1.6 10L6.2 4l1.3 7 1-3h6.5',
  // a talking head
  voice: 'M6 7.2a2.6 2.6 0 1 0 0-5.2a2.6 2.6 0 0 0 0 5.2zM1.5 14c0-2.8 2-4.4 4.5-4.4s4.5 1.6 4.5 4.4M11 3.2a3 3 0 0 1 0 3M13 1.8a5.6 5.6 0 0 1 0 5.8',
  // a slider
  level: 'M1.5 8h6M11.5 8h3M9.5 10a2 2 0 1 0 0-4a2 2 0 0 0 0 4z',
  // a speaker
  sound: 'M2 6v4h2.6L8.5 13V3L4.6 6zM11 6a3 3 0 0 1 0 4M13 4a5.6 5.6 0 0 1 0 8',
  // no sound
  soundOff: 'M2 6v4h2.6L8.5 13V3L4.6 6zM11 6l3.5 4M14.5 6L11 10',
  // a bell
  bell: 'M3 11.8c1.2-1 1.4-2.4 1.4-4.6a3.6 3.6 0 0 1 7.2 0c0 2.2.2 3.6 1.4 4.6zM8 3.6V2M6.6 13.8a1.5 1.5 0 0 0 2.8 0',
  // play (listen)
  play: 'M5 3.2v9.6l7.6-4.8z',
  // a screen with a crossed out sound
  pc: 'M1.5 2.5h13v8.5h-13zM5.5 13.5h5M8 11v2.5M4 5.8v2h1.3L7 9.2V4.4L5.3 5.8zM9.5 5.5l2.6 2.6M12.1 5.5L9.5 8.1',
  // one listener
  one: 'M8 7.4a2.6 2.6 0 1 0 0-5.2a2.6 2.6 0 0 0 0 5.2zM3.4 14c0-2.7 2-4.3 4.6-4.3s4.6 1.6 4.6 4.3',
  // everybody listens
  all: 'M8 8a2.1 2.1 0 1 0 0-4.2a2.1 2.1 0 0 0 0 4.2zM4.4 13.6c0-2.2 1.5-3.6 3.6-3.6s3.6 1.4 3.6 3.6M3.2 7.2a1.6 1.6 0 1 1 .9-2.9M.8 11.6c0-1.6.8-2.6 2.2-2.8M12.8 7.2a1.6 1.6 0 1 0-.9-2.9M15.2 11.6c0-1.6-.8-2.6-2.2-2.8',
  // the clock waits
  pause: 'M5.5 3.5v9M10.5 3.5v9',
  // a snowflake
  snow: 'M8 1.5v13M2.4 4.75l11.2 6.5M13.6 4.75l-11.2 6.5M6.3 2.9L8 4.4l1.7-1.5M6.3 13.1L8 11.6l1.7 1.5',
  // keyboard
  keyboard: 'M1.5 4h13v8.5h-13zM4 6.7h.01M6.7 6.7h.01M9.3 6.7h.01M12 6.7h.01M4.5 10h7',
}
export function SettingIcon({ name }: { name: keyof typeof SETTING_ICONS }) {
  return (
    <svg className="set-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d={SETTING_ICONS[name]} />
    </svg>
  )
}
