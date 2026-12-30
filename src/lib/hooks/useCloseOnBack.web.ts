import {useEffect, useEffectEvent} from 'react'

/*
 * While something is open over the page, the history has one more entry for the
 * same page on top, the guard. Going back from it closes what was opened last
 * instead of leaving the page.
 *
 * The rest of the app, React Navigation above all, must not notice the guard, so
 * the history's methods are wrapped here and the events of moving on and off the
 * guard are kept to this module.
 */

type HistoryCall = Parameters<History['pushState']>

/** Dialogs often open one another, and links in menus change the page. */
const SETTLE_DELAY = 50
/** Browsers don't say so when they don't move. */
const TRAVERSAL_TIMEOUT = 300

const pushState = history.pushState.bind(history)
const replaceState = history.replaceState.bind(history)
const go = history.go.bind(history)

/** Closes each open thing, the one opened last at the end. */
const layers: (() => void)[] = []

/** Whether the last known entry was the guard. */
let wasOnGuard = false
/** Whether the guard is the entry after this one, left by going back. */
let isGuardAhead = false
/** What replaced the page's entry while the guard was on top of it. */
let missedReplace: HistoryCall | undefined
let isMoving = false
let movingTimeout: ReturnType<typeof setTimeout> | undefined
let updateTimeout: ReturnType<typeof setTimeout> | undefined
/** Calls that have to wait until a move is over. */
let waiting: (() => void)[] = []

function isOnGuard() {
  return !!(history.state as {isGuard?: boolean} | null)?.isGuard
}

function move(by: 1 | -1) {
  isMoving = true
  isGuardAhead = false
  go(by)
  movingTimeout = setTimeout(onMoved, TRAVERSAL_TIMEOUT)
}

function onMoved() {
  clearTimeout(movingTimeout)
  isMoving = false
  onPageEntry()
  const calls = waiting
  waiting = []
  for (const call of calls) call()
  update()
}

function onPageEntry() {
  wasOnGuard = isOnGuard()
  if (!wasOnGuard && missedReplace) {
    replaceState(...missedReplace)
    missedReplace = undefined
  }
}

function update() {
  clearTimeout(updateTimeout)
  if (isMoving) return
  if (layers.length > 0 && !isOnGuard()) {
    if (isGuardAhead) {
      move(1)
    } else {
      pushState({...history.state, isGuard: true}, '')
      wasOnGuard = true
    }
  } else if (layers.length === 0 && isOnGuard()) {
    move(-1)
  }
}

function updateSoon() {
  clearTimeout(updateTimeout)
  updateTimeout = setTimeout(update, SETTLE_DELAY)
}

function onPopState(event: PopStateEvent) {
  if (isMoving) {
    event.stopImmediatePropagation()
    onMoved()
  } else if (wasOnGuard && !isOnGuard() && isSamePage()) {
    event.stopImmediatePropagation()
    onPageEntry()
    isGuardAhead = true
    layers.at(-1)?.()
    updateSoon()
  } else {
    if (!wasOnGuard && isOnGuard() && isSamePage()) {
      event.stopImmediatePropagation()
    }
    missedReplace = undefined
    isGuardAhead = false
    wasOnGuard = isOnGuard()
    updateSoon()
  }
  pageId = getPageId()
}

/** React Navigation gives each of its entries an id, which the guard shares. */
function getPageId() {
  return (history.state as {id?: string} | null)?.id
}
let pageId = getPageId()

function isSamePage() {
  return getPageId() === pageId
}

history.pushState = (...args) => {
  if (isMoving) {
    waiting.push(() => history.pushState(...args))
    return
  }
  if (isOnGuard()) {
    // The page changes while something is open, or just closed.
    replaceState(...args)
  } else {
    pushState(...args)
  }
  missedReplace = undefined
  isGuardAhead = false
  wasOnGuard = false
  pageId = getPageId()
  updateSoon()
}

history.replaceState = (...args) => {
  if (isMoving) {
    waiting.push(() => history.replaceState(...args))
    return
  }
  if (isOnGuard()) {
    const [data, unused, url] = args
    replaceState({...data, isGuard: true}, unused, url)
    // Until the page's own entry gets this, it has its old id, so pageId stays.
    missedReplace = args
  } else {
    replaceState(...args)
    pageId = getPageId()
  }
}

history.go = (by = 0) => {
  if (isMoving) {
    waiting.push(() => history.go(by))
    return
  }
  go(by < 0 && isOnGuard() ? by - 1 : by)
}

// Capturing, to be ahead of React Navigation.
window.addEventListener('popstate', onPopState, true)

if (isOnGuard()) {
  // Left by a reload. What was open then is closed now.
  replaceState({...history.state, isGuard: undefined}, '')
}

/**
 * Closes something with the browser's or the phone's way back while it is open,
 * instead of leaving the page. `onClose` may also leave it open, to ask first.
 */
export function useCloseOnBack(isOpen: boolean, onClose: () => void) {
  const close = useEffectEvent(onClose)

  useEffect(() => {
    if (!isOpen) return
    const layer = () => close()
    layers.push(layer)
    update()
    return () => {
      layers.splice(layers.indexOf(layer), 1)
      updateSoon()
    }
  }, [isOpen])
}
