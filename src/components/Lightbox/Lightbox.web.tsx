import {useEffect, useEffectEvent, useRef, useState} from 'react'
import {useLingui} from '@lingui/react/macro'
import * as FocusGuards from '@radix-ui/react-focus-guards'
import * as FocusScope from '@radix-ui/react-focus-scope'
import {RemoveScrollBar} from 'react-remove-scroll-bar'

import {saveImageToMediaLibrary} from '#/lib/media/manip'
import {useDownloadFormat} from '#/state/preferences/download-format'
import {ThemeProvider} from '#/alf'
import ImageView from '#/components/Lightbox/pager/ImagePager'
import {useLightbox, useLightboxControls} from '#/components/Lightbox/state'
import * as Toast from '#/components/Toast'
import {useKeyboardShortcutsPreference} from '#/features/keyboardShortcuts/preferences'

export function Lightbox() {
  const {activeLightbox} = useLightbox()
  // Stays until the picture is back in its place.
  const [isShown, setIsShown] = useState(false)
  if (activeLightbox && !isShown) {
    setIsShown(true)
  }
  if (!isShown) {
    return null
  }
  return (
    <ThemeProvider theme="dark">
      <LightboxDialog onFullyClosed={() => setIsShown(false)} />
    </ThemeProvider>
  )
}

function LightboxDialog({onFullyClosed}: {onFullyClosed: () => void}) {
  const {t: l} = useLingui()
  const {activeLightbox} = useLightbox()
  const {closeLightbox} = useLightboxControls()
  const {enabled: shortcutsEnabled} = useKeyboardShortcutsPreference()
  const downloadFormat = useDownloadFormat() ?? 'original'
  const isOpen = !!activeLightbox
  FocusGuards.useFocusGuards()

  const onShare = async (url: string) => {
    if (navigator.share) {
      try {
        await navigator.share({url})
      } catch {
        // User cancelled or share failed; no-op
      }
    } else {
      try {
        await navigator.clipboard.writeText(url)
        Toast.show(l`Link copied to clipboard`)
      } catch {
        Toast.show(l`Failed to copy link`, {type: 'error'})
      }
    }
  }

  const onSave = async (uri: string, format: string, downloadName?: string) => {
    try {
      await saveImageToMediaLibrary({uri, format, downloadName})
      // This only starts a browser download, so success can't be confirmed.
      if (format !== downloadFormat) {
        Toast.show(l`Download started`)
      }
    } catch {
      Toast.show(l`Failed to save image`, {type: 'error'})
    }
  }

  return (
    <FocusScope.FocusScope loop trapped={isOpen} asChild>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={l`Image viewer`}
        onKeyDown={event => {
          if (
            shortcutsEnabled &&
            event.key.toLowerCase() === 'i' &&
            !event.repeat &&
            !event.defaultPrevented &&
            !event.altKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey &&
            event.currentTarget.contains(event.target as Node)
          ) {
            event.preventDefault()
            closeLightbox()
          }
        }}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 10,
          outline: 'none',
          // Keeps the browser's own zoom and scrolling out of the gestures.
          touchAction: 'none',
          pointerEvents: isOpen ? 'auto' : 'none',
        }}>
        {isOpen && <RemoveScrollBar />}
        {isOpen && <CloseWithBackAndEscape onClose={closeLightbox} />}
        <ImageView
          lightbox={activeLightbox}
          onRequestClose={closeLightbox}
          onFullyClosed={onFullyClosed}
          onPressShare={uri => void onShare(uri)}
          onPressSave={(uri, format, downloadName) =>
            void onSave(uri, format, downloadName)
          }
        />
      </div>
    </FocusScope.FocusScope>
  )
}

function CloseWithBackAndEscape({onClose}: {onClose: () => void}) {
  const close = useEffectEvent(onClose)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Push a history entry so the browser back button closes the lightbox
  // instead of navigating away from the page.
  const closedByPopStateRef = useRef(false)
  useEffect(() => {
    history.pushState({lightbox: true}, '')

    const handlePopState = () => {
      closedByPopStateRef.current = true
      close()
    }
    window.addEventListener('popstate', handlePopState)

    return () => {
      window.removeEventListener('popstate', handlePopState)
      // Only pop our entry if it's still the current one. If navigation
      // already pushed a new entry on top, leave the orphaned entry —
      // it shares the same URL so traversing through it is harmless.
      if (
        !closedByPopStateRef.current &&
        (history.state as {lightbox?: boolean})?.lightbox
      ) {
        history.back()
      }
    }
  }, [])

  return null
}
