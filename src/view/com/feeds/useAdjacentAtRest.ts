import {useEffect, useState} from 'react'

import {IS_NATIVE, IS_WEB_TOUCH_DEVICE} from '#/env'

const REST_DELAY = 1e3

/**
 * On the web the feeds next to the one that is shown are only wanted where a
 * finger can pull them in, and not while the page is still busy.
 */
export function useAdjacentAtRest(isAdjacent: boolean) {
  const waits = !IS_NATIVE && IS_WEB_TOUCH_DEVICE && isAdjacent
  const [isAtRest, setIsAtRest] = useState(false)

  useEffect(() => {
    if (!waits) return
    const timeout = setTimeout(() => setIsAtRest(true), REST_DELAY)
    return () => {
      clearTimeout(timeout)
      setIsAtRest(false)
    }
  }, [waits])

  return isAdjacent && (!waits || isAtRest)
}
