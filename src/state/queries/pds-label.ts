import {useCallback, useEffect, useSyncExternalStore} from 'react'

import {usePdsViewabilityStore} from '#/state/pds-viewability'
import {useFaviconService} from '#/state/preferences/favicon-service'
import {
  getFaviconServiceUrl,
  getPdsFallbackFaviconUrl,
  isBridgedPdsUrl,
  isBskyPdsUrl,
} from '#/state/queries/pds-label.util'
import {
  getPdsLabelSnapshot,
  requestPdsLabel,
  subscribePdsLabel,
} from '#/state/queries/pds-label-resolver'

export {getPdsFallbackFaviconUrl, isBridgedPdsUrl, isBskyPdsUrl}

/**
 * Asks for the label once the profile gets near the viewport. That happens
 * outside of rendering, so only an answer draws the badge again.
 */
export function usePdsLabelQuery(did: string | undefined) {
  const store = usePdsViewabilityStore()
  const subscribe = useCallback(
    (listener: () => void) =>
      did ? subscribePdsLabel(did, listener) : () => {},
    [did],
  )
  const getSnapshot = useCallback(() => getPdsLabelSnapshot(did ?? ''), [did])
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  useEffect(() => {
    if (!did) return
    const request = () => {
      const priority = store ? store.getPriority(did) : 'visible'
      if (priority !== 'off') {
        requestPdsLabel(did as `did:${string}:${string}`, priority)
      }
    }
    request()
    return store?.subscribe(did, request)
  }, [did, store])

  return snapshot
}

export function usePdsFaviconUrl(pdsUrl: string | undefined) {
  const faviconService = useFaviconService()
  return pdsUrl && faviconService
    ? getFaviconServiceUrl(pdsUrl, faviconService)
    : undefined
}
