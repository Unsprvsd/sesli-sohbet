/** the empty part of the middle: only there a click reaches the trees / the goose (never through a panel) */
export const isFree = (t: EventTarget | null) => t instanceof Element && (t.matches('.stage, .content, .layout') || !!t.closest('.idle'))
