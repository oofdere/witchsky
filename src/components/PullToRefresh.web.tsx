import {useEffect, useEffectEvent, useRef} from 'react'

import {useTheme} from '#/alf'
import {IS_WEB_MOBILE_IOS} from '#/env'

const THRESHOLD = 96
const EDGE = 24
const HIDDEN = 'scale(0)'
const SPIN = `@keyframes list-refresh {
  from {transform: rotate(270deg)}
  to {transform: rotate(630deg)}
}`

let windowLists = 0
let restoreOverscroll: () => void

function ownsTouch(target: Element, surface: HTMLElement, list: HTMLElement) {
  for (
    let el: Element | null = target;
    el && el !== surface;
    el = el.parentElement
  ) {
    if (el === list) continue
    if (
      el.matches(
        'input, textarea, [contenteditable=true], [role=dialog], [data-refresh-list]',
      )
    ) {
      return false
    }
    if (
      el.scrollHeight > el.clientHeight &&
      /auto|scroll/.test(getComputedStyle(el).overflowY)
    ) {
      return false
    }
  }
  return true
}

export function PullToRefresh({
  listRef,
  scrollsWindow,
  refreshing,
  onRefresh,
}: {
  listRef: React.RefObject<HTMLElement | null>
  scrollsWindow: boolean
  refreshing?: boolean
  onRefresh: () => void
}) {
  const t = useTheme()
  const indicator = useRef<HTMLDivElement>(null)
  const icon = useRef<SVGSVGElement>(null)
  const finish = useRef<(() => void) | null>(null)
  const timedOut = useRef(false)
  const refresh = useEffectEvent(onRefresh)
  const isRefreshing = useEffectEvent(() => refreshing && !timedOut.current)

  useEffect(() => {
    if (!refreshing) {
      timedOut.current = false
      finish.current?.()
    }
  }, [refreshing])

  useEffect(() => {
    const list = listRef.current!
    const surface = scrollsWindow
      ? (list.closest<HTMLElement>('.wsky-screen') ?? list)
      : list
    const badge = indicator.current!
    const arrow = icon.current!
    list.setAttribute('data-refresh-list', '')
    if (scrollsWindow && windowLists++ === 0) {
      const {documentElement, body} = document
      const rootValue = documentElement.style.overscrollBehaviorY
      const bodyValue = body.style.overscrollBehaviorY
      documentElement.style.overscrollBehaviorY = 'none'
      body.style.overscrollBehaviorY = 'none'
      restoreOverscroll = () => {
        documentElement.style.overscrollBehaviorY = rootValue
        body.style.overscrollBehaviorY = bodyValue
      }
    }
    let start: Touch | undefined
    let pulling = false
    let armed = false
    let timeout: number | undefined
    const atTop = () => (scrollsWindow ? window.scrollY : list.scrollTop) <= 0

    function hide() {
      window.clearTimeout(timeout)
      finish.current = null
      arrow.style.animation = ''
      badge.style.transition = 'transform 160ms ease-out'
      badge.style.transform = HIDDEN
    }

    function cancel() {
      surface.removeEventListener('touchmove', move)
      start = undefined
      if (pulling) hide()
      pulling = armed = false
    }

    function down(e: TouchEvent) {
      cancel()
      if (
        e.touches.length !== 1 ||
        finish.current ||
        isRefreshing() ||
        !atTop() ||
        (window.visualViewport?.scale ?? 1) > 1 ||
        e.touches[0].clientX < EDGE ||
        e.touches[0].clientX > window.innerWidth - EDGE ||
        !ownsTouch(e.target as Element, surface, list)
      )
        return
      start = e.touches[0]
      surface.addEventListener('touchmove', move, {passive: false})
    }

    function move(e: TouchEvent) {
      if (!start || e.touches.length !== 1 || e.defaultPrevented)
        return cancel()
      const finger = e.touches[0]
      const dy = finger.clientY - start.clientY
      if (!pulling) {
        const dx = Math.abs(finger.clientX - start.clientX)
        if (Math.max(dx, Math.abs(dy)) < 10) return
        if (dy <= dx || !atTop() || isRefreshing()) return cancel()
        pulling = true
        badge.style.transition = 'none'
      }
      if (e.cancelable) e.preventDefault()
      armed = dy >= THRESHOLD
      const progress = Math.max(0, Math.min(1, dy / THRESHOLD))
      const distance =
        progress * 64 + Math.min(32, Math.max(0, dy - THRESHOLD) / 4)
      badge.style.transform = `translateY(${distance}px) scale(${progress})`
      arrow.style.transform = `rotate(${progress * 270}deg)`
    }

    function up(e: TouchEvent) {
      if (!armed || e.touches.length || isRefreshing() || !atTop())
        return cancel()
      pulling = false
      cancel()
      badge.style.transition = 'transform 160ms ease-out'
      badge.style.transform = 'translateY(56px)'
      arrow.style.animation = 'list-refresh 800ms linear infinite'
      finish.current = hide
      timeout = window.setTimeout(() => {
        timedOut.current = true
        hide()
      }, 15000)
      refresh()
    }

    surface.addEventListener('touchstart', down, {passive: true})
    surface.addEventListener('touchend', up, {passive: true})
    surface.addEventListener('touchcancel', cancel, {passive: true})
    return () => {
      cancel()
      hide()
      surface.removeEventListener('touchstart', down)
      surface.removeEventListener('touchend', up)
      surface.removeEventListener('touchcancel', cancel)
      list.removeAttribute('data-refresh-list')
      if (scrollsWindow && --windowLists === 0) {
        restoreOverscroll()
      }
    }
  }, [listRef, scrollsWindow])

  return (
    <div
      ref={indicator}
      aria-hidden="true"
      style={{
        position: scrollsWindow ? 'fixed' : 'absolute',
        pointerEvents: 'none',
        zIndex: 10,
        top: scrollsWindow ? 60 : 0,
        left: '50%',
        marginLeft: -20,
        padding: 8,
        borderRadius: 20,
        backgroundColor: t.atoms.bg.backgroundColor,
        boxShadow: IS_WEB_MOBILE_IOS ? undefined : '0 2px 6px #0004',
        transform: HIDDEN,
      }}>
      <style>{SPIN}</style>
      <svg
        ref={icon}
        width="24"
        height="24"
        viewBox="0 0 24 24"
        style={{display: 'block'}}>
        {IS_WEB_MOBILE_IOS ? (
          Array.from({length: 8}, (_, i) => (
            <rect
              key={i}
              x="10.5"
              y="1"
              width="3"
              height="6"
              rx="1.5"
              transform={`rotate(${45 * i} 12 12)`}
              fill={t.palette.contrast_700}
              opacity={(i + 1) / 8}
            />
          ))
        ) : (
          <path
            fill={t.palette.primary_500}
            d="M20 4v7h-7l2.9-2.9a5.5 5.5 0 1 0 1.4 5.4h2.6a8 8 0 1 1-2.2-7.2Z"
          />
        )}
      </svg>
    </div>
  )
}
