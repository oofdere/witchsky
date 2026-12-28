import {startTransition, useEffect, useState} from 'react'

/**
 * Drawing a whole page of posts at once stops everything else for a while. A
 * list that is hidden when its rows arrive, such as the feed next to the one
 * that is shown, gets them one at a time while there is nothing else to do: a
 * screenful, and the rest once it is shown.
 */
export function useRowsInParts<T>(
  rows: ArrayLike<T> | null | undefined,
  {isHidden, screenful}: {isHidden: boolean; screenful: number},
): T[] {
  const all = (rows ?? []) as T[]
  const [count, setCount] = useState(Infinity)
  if (isHidden && count === Infinity) {
    setCount(all.length)
  }
  if (
    !isHidden &&
    count !== Infinity &&
    count >= Math.max(all.length, screenful)
  ) {
    setCount(Infinity)
  }

  const isWaiting =
    count < (isHidden ? Math.min(all.length, screenful) : all.length)
  useEffect(() => {
    if (!isWaiting) return
    return whenIdle(() => startTransition(() => setCount(count + 1)))
  }, [isWaiting, count])

  return count < all.length ? all.slice(0, count) : all
}

function whenIdle(run: () => void) {
  if (typeof requestIdleCallback === 'function') {
    const handle = requestIdleCallback(run)
    return () => cancelIdleCallback(handle)
  }
  // Safari has no idle callbacks.
  const handle = setTimeout(run, 40)
  return () => clearTimeout(handle)
}
