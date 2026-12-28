import {useEffect, useEffectEvent} from 'react'

/** How far a finger moves before it's clear which way it goes. */
const SLOP = 10
/** In pixels per millisecond. A faster swipe turns the page however short. */
const FLING_VELOCITY = 0.2
const VELOCITY_WINDOW = 100

type Part = {
  offset: number
  page: HTMLElement
  css: string
  slides: HTMLElement[]
}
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
  onEnd: (page: number) => void
  onPullPastFirst: () => void
}) {
  const start = useEffectEvent((pages: HTMLElement): Drag => {
    const width = pages.clientWidth
    const scrollY = window.scrollY
    const parts: Part[] = []
    for (const offset of [0, -1, 1]) {
      const page = pages.children[selectedPage + offset] as
        HTMLElement | undefined
      if (!page) continue
      const css = page.style.cssText
      if (offset !== 0) {
        const top = scrollY - getScrollY(selectedPage + offset)
        Object.assign(page.style, {
          display: 'flex',
          position: 'absolute',
          left: 0,
          right: 0,
          top: top + 'px',
        })
      }
      parts.push({offset, page, css, slides: getSlides(page)})
    }
    pages.style.overflowX = 'clip'
    onStart()
    return {from: selectedPage, width, dx: 0, parts}
  })
  const progress = useEffectEvent(onProgress)
  const settle = useEffectEvent(onSettle)
  const end = useEffectEvent(onEnd)
  const pullPastFirst = useEffectEvent(onPullPastFirst)

  useEffect(() => {
    const pages = pagesRef.current
    if (!pages) return

    let finger: {id: number; x: number; y: number} | undefined
    let samples: {x: number; time: number}[] = []
    let drag: Drag | undefined
    let finishSettling: (() => void) | undefined

    const clear = () => {
      for (const {page, css, slides} of drag?.parts ?? []) {
        for (const slide of slides) {
          slide.style.translate = ''
          slide.style.transition = ''
        }
        page.style.cssText = css
      }
      pages.style.overflowX = ''
      drag = undefined
    }

    const onPointerDown = (e: PointerEvent) => {
      finishSettling?.()
      finger = undefined
      if (e.pointerType !== 'touch' || !e.isPrimary) return
      if (scrollsSideways(e.target as HTMLElement, pages)) return
      finger = {id: e.pointerId, x: e.clientX, y: e.clientY}
      samples = [{x: e.clientX, time: e.timeStamp}]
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
        finger.x = e.clientX
      }
      samples = samples.filter(s => e.timeStamp - s.time < VELOCITY_WINDOW)
      samples.push({x: e.clientX, time: e.timeStamp})

      drag.dx = e.clientX - finger.x
      const towards = drag.dx < 0 ? 1 : -1
      const canTurn = drag.parts.some(part => part.offset === towards)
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
      const isTurned =
        e.type === 'pointerup' &&
        (Math.abs(getVelocity(samples, e.timeStamp)) > FLING_VELOCITY
          ? Math.sign(getVelocity(samples, e.timeStamp)) === -towards
          : Math.abs(dx) > width / 2)
      const canTurn = parts.some(part => part.offset === towards)
      const to = isTurned && canTurn ? from + towards : from

      for (const slide of parts.flatMap(part => part.slides)) {
        slide.style.transition = `translate ${settleDuration}ms ${settleEasing}`
      }
      place(drag, (from - to) * width)
      settle(to)

      const timeout = setTimeout(() => finishSettling?.(), settleDuration)
      finishSettling = () => {
        clearTimeout(timeout)
        finishSettling = undefined
        clear()
        end(to)
        if (isTurned && from === 0 && towards === -1) pullPastFirst()
      }
    }

    pages.addEventListener('pointerdown', onPointerDown)
    pages.addEventListener('pointermove', onPointerMove)
    pages.addEventListener('pointerup', onPointerEnd)
    pages.addEventListener('pointercancel', onPointerEnd)
    return () => {
      finishSettling?.()
      clear()
      pages.removeEventListener('pointerdown', onPointerDown)
      pages.removeEventListener('pointermove', onPointerMove)
      pages.removeEventListener('pointerup', onPointerEnd)
      pages.removeEventListener('pointercancel', onPointerEnd)
    }
  }, [pagesRef, settleDuration, settleEasing])
}

/**
 * What moves within a page. Moving the page itself would take along what is
 * fixed to the window, such as the button for a new post.
 */
function getSlides(page: HTMLElement) {
  const slides = [...page.querySelectorAll<HTMLElement>('[data-slide]')].filter(
    slide => !slide.parentElement?.closest('[data-slide]'),
  )
  return slides.length > 0 ? slides : [page]
}

function place({parts, width}: Drag, dx: number) {
  for (const {offset, slides} of parts) {
    for (const slide of slides) {
      slide.style.translate = offset * width + dx + 'px'
    }
  }
}

function getVelocity(samples: {x: number; time: number}[], now: number) {
  const recent = samples.filter(s => now - s.time < VELOCITY_WINDOW)
  const first = recent[0]
  const last = recent.at(-1)
  if (!first || !last || first.time === last.time) return 0
  return (last.x - first.x) / (last.time - first.time)
}

function scrollsSideways(from: HTMLElement, until: HTMLElement) {
  for (
    let node: HTMLElement | null = from;
    node && node !== until;
    node = node.parentElement
  ) {
    if (
      node.scrollWidth > node.clientWidth + 1 &&
      /auto|scroll/.test(getComputedStyle(node).overflowX)
    ) {
      return true
    }
  }
  return false
}
