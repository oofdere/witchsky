import {useEffect, useEffectEvent} from 'react'

/** How far a finger moves before it's clear which way it goes. */
const SLOP = 10
/** In pixels per millisecond. A faster swipe turns the page however short. */
const FLING_VELOCITY = 0.2
const VELOCITY_WINDOW = 100

/** The column a page is shown in, and what moves within it. */
type Slide = {column: HTMLElement; content: HTMLElement; width: number}
type Part = {
  offset: number
  page: HTMLElement
  css: string
  slides: Slide[]
}
type Sample = {x: number; time: number}
type Drag = {from: number; width: number; dx: number; parts: Part[]}

/**
 * Lets a finger pull the next or the previous page in. All pages share the
 * window's scroll position, so the neighbours are laid over the page that is
 * shown, as far up or down as they were left.
 */
export function useSwipeBetweenPages({
  pagesRef,
  selectedPage,
  settleDuration,
  settleEasing,
  getScrollY,
  onStart,
  onProgress,
  onSettle,
  onEnd,
  onPullPastFirst,
}: {
  /** The element whose children are the pages. */
  pagesRef: React.RefObject<HTMLElement | null>
  selectedPage: number
  settleDuration: number
  settleEasing: string
  /** Where the window will be scrolled to once this page is selected. */
  getScrollY: (page: number) => number
  onStart: () => void
  onProgress: (page: number) => void
  onSettle: (page: number) => void
  /** `putBack` undoes what the finger did to the pages, and has to be called. */
  onEnd: (page: number, putBack: () => void) => void
  onPullPastFirst: () => void
}) {
  const start = useEffectEvent((pages: HTMLElement): Drag => {
    const page = pages.children[selectedPage] as HTMLElement
    const part = getPart(page, 0)
    const width = part.slides[0]?.width ?? pages.clientWidth
    onStart()
    return {from: selectedPage, width, dx: 0, parts: [part]}
  })
  /** Showing a page lays all of it out, so only the one that's pulled in is. */
  const show = useEffectEvent((pages: HTMLElement, offset: number) => {
    const page = pages.children[selectedPage + offset] as
      HTMLElement | undefined
    if (!page) return
    const top = window.scrollY - getScrollY(selectedPage + offset)
    return getPart(page, offset, {
      display: 'flex',
      position: 'absolute',
      left: '0',
      right: '0',
      top: top + 'px',
    })
  })
  const progress = useEffectEvent(onProgress)
  const settle = useEffectEvent(onSettle)
  const end = useEffectEvent(onEnd)
  const pullPastFirst = useEffectEvent(onPullPastFirst)

  useEffect(() => {
    const pages = pagesRef.current
    if (!pages) return

    // While zoomed in, a sideways finger moves the view instead.
    const onZoom = () => {
      pages.style.touchAction = isZoomedIn() ? '' : 'pan-y pinch-zoom'
    }
    onZoom()

    let finger: {id: number; x: number; y: number} | undefined
    let touched: Sample = {x: 0, time: 0}
    let samples: Sample[] = []
    let drag: Drag | undefined
    let finishSettling: (() => void) | undefined

    const clear = () => {
      for (const {page, css, slides} of drag?.parts ?? []) {
        for (const {column, content} of slides) {
          column.style.overflowX = ''
          content.style.translate = ''
          content.style.transition = ''
        }
        page.style.cssText = css
      }
      drag = undefined
    }

    const onPointerDown = (e: PointerEvent) => {
      finishSettling?.()
      finger = undefined
      if (e.pointerType !== 'touch' || !e.isPrimary || isZoomedIn()) return
      if (keepsFinger(e.target as HTMLElement, pages)) return
      finger = {id: e.pointerId, x: e.clientX, y: e.clientY}
      touched = {x: e.clientX, time: e.timeStamp}
      samples = [touched]
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!finger || e.pointerId !== finger.id) return
      if (!drag) {
        const dx = Math.abs(e.clientX - finger.x)
        const dy = Math.abs(e.clientY - finger.y)
        if (dy > SLOP && dy > dx) {
          finger = undefined
          return
        }
        if (dx < SLOP) return
        pages.setPointerCapture(e.pointerId)
        drag = start(pages)
        finger.x += Math.sign(e.clientX - finger.x) * SLOP
      }
      samples = samples.filter(s => e.timeStamp - s.time < VELOCITY_WINDOW)
      samples.push({x: e.clientX, time: e.timeStamp})

      drag.dx = e.clientX - finger.x
      const towards = -Math.sign(drag.dx)
      let canTurn = drag.parts.some(part => part.offset === towards)
      if (!canTurn) {
        const part = show(pages, towards)
        if (part) drag.parts.push(part)
        canTurn = !!part
      }
      const shown = canTurn ? drag.dx : drag.dx * 0.3
      place(drag, shown)
      progress(canTurn ? drag.from - shown / drag.width : drag.from)
    }

    const onPointerEnd = (e: PointerEvent) => {
      if (e.pointerId !== finger?.id) return
      finger = undefined
      if (!drag) return

      const {from, dx, width, parts} = drag
      const towards = dx < 0 ? 1 : -1
      const velocity = getVelocity(samples, touched, e.timeStamp)
      const isTurned =
        e.type === 'pointerup' &&
        (Math.abs(velocity) > FLING_VELOCITY
          ? Math.sign(velocity) === -towards
          : Math.abs(dx) > width / 2)
      const canTurn = parts.some(part => part.offset === towards)
      const to = isTurned && canTurn ? from + towards : from

      for (const {content} of parts.flatMap(part => part.slides)) {
        content.style.transition = `translate ${settleDuration}ms ${settleEasing}`
      }
      place(drag, (from - to) * width)
      settle(to)

      const timeout = setTimeout(() => finishSettling?.(), settleDuration)
      finishSettling = () => {
        clearTimeout(timeout)
        finishSettling = undefined
        end(to, clear)
        if (isTurned && from === 0 && towards === -1) pullPastFirst()
      }
    }

    window.visualViewport?.addEventListener('resize', onZoom)
    pages.addEventListener('pointerdown', onPointerDown)
    pages.addEventListener('pointermove', onPointerMove)
    pages.addEventListener('pointerup', onPointerEnd)
    pages.addEventListener('pointercancel', onPointerEnd)
    return () => {
      finishSettling?.()
      clear()
      window.visualViewport?.removeEventListener('resize', onZoom)
      pages.removeEventListener('pointerdown', onPointerDown)
      pages.removeEventListener('pointermove', onPointerMove)
      pages.removeEventListener('pointerup', onPointerEnd)
      pages.removeEventListener('pointercancel', onPointerEnd)
    }
  }, [pagesRef, settleDuration, settleEasing])
}

function isZoomedIn() {
  return (window.visualViewport?.scale ?? 1) > 1
}

function getPart(
  page: HTMLElement,
  offset: number,
  style?: Partial<CSSStyleDeclaration>,
): Part {
  const css = page.style.cssText
  Object.assign(page.style, style)
  const slides = getSlides(page)
  for (const {column} of slides) column.style.overflowX = 'clip'
  return {offset, page, css, slides}
}

/**
 * A page can be wider than the column it shows, and what is fixed to the
 * window, such as the button for a new post, has to stay. So only what is in
 * the column moves, and doesn't show outside of it.
 */
function getSlides(page: HTMLElement): Slide[] {
  const columns = [
    ...page.querySelectorAll<HTMLElement>('[data-slide]'),
  ].filter(column => !column.parentElement?.closest('[data-slide]'))
  return (columns.length > 0 ? columns : [page]).flatMap(column => {
    const content = column.firstElementChild as HTMLElement | null
    return content ? [{column, content, width: column.clientWidth}] : []
  })
}

function place({parts, width}: Drag, dx: number) {
  for (const {offset, slides} of parts) {
    for (const slide of slides) {
      slide.content.style.translate = (offset + dx / width) * slide.width + 'px'
    }
  }
}

function getVelocity(samples: Sample[], touched: Sample, now: number) {
  const recent = samples.filter(s => now - s.time < VELOCITY_WINDOW)
  const last = recent.at(-1)
  if (!last) return 0
  // A page that is busy hears of the finger's moves late, and of few of them.
  const first = recent.length > 1 ? recent[0] : touched
  return last.time > first.time
    ? (last.x - first.x) / (last.time - first.time)
    : 0
}

/** Whether the finger is on something that it scrolls or drags sideways. */
function keepsFinger(from: HTMLElement, until: HTMLElement) {
  for (
    let node: HTMLElement | null = from;
    node && node !== until;
    node = node.parentElement
  ) {
    const {touchAction, overflowX} = getComputedStyle(node)
    if (touchAction === 'none') return true
    if (
      node.scrollWidth > node.clientWidth + 1 &&
      /auto|scroll/.test(overflowX)
    ) {
      return true
    }
  }
  return false
}
