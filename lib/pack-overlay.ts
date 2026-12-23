// Lock page scroll while a pack overlay is open, without moving the page.
// Returns a restore function. Scroll position is preserved because we only
// toggle overflow (no position:fixed body trick, which jumps to the top).
export function lockBodyScroll(): () => void {
  const html = document.documentElement
  const body = document.body
  const prev = {
    htmlOverflow: html.style.overflow,
    bodyOverflow: body.style.overflow,
    bodyPaddingRight: body.style.paddingRight,
    overscroll: body.style.overscrollBehavior,
  }
  const scrollbar = window.innerWidth - html.clientWidth
  html.style.overflow = 'hidden'
  body.style.overflow = 'hidden'
  body.style.overscrollBehavior = 'none'
  if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`
  return () => {
    html.style.overflow = prev.htmlOverflow
    body.style.overflow = prev.bodyOverflow
    body.style.paddingRight = prev.bodyPaddingRight
    body.style.overscrollBehavior = prev.overscroll
  }
}
