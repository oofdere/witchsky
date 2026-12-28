import {useEffect} from 'react'
import {StyleSheet} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useNonReactiveCallback} from '#/lib/hooks/useNonReactiveCallback'
import {useEnableSquareButtons} from '#/state/preferences/enable-square-buttons'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button} from '#/components/Button'
import {
  ChevronLeft_Stroke2_Corner0_Rounded as ChevronLeftIcon,
  ChevronRight_Stroke2_Corner0_Rounded as ChevronRightIcon,
} from '#/components/icons/Chevron'
import {IS_WEB_TOUCH_DEVICE} from '#/env'

type Props = {
  index: number
  count: number
  onSelect: (index: number) => void
}

/** The arrow keys, and arrow buttons where there is a mouse. */
export function PagerArrows({index, count, onSelect}: Props) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtPhone} = useBreakpoints()
  const enableSquareButtons = useEnableSquareButtons()

  const onKeyDown = useNonReactiveCallback((e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' && index > 0) {
      onSelect(index - 1)
    } else if (e.key === 'ArrowRight' && index < count - 1) {
      onSelect(index + 1)
    }
  })
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onKeyDown])

  if (IS_WEB_TOUCH_DEVICE) return null

  const buttonProps = {
    hoverStyle: styles.blurredBackdropHover,
    color: 'secondary',
    shape: enableSquareButtons ? 'square' : 'round',
    size: gtPhone ? 'large' : 'small',
  } as const
  const iconProps = {
    size: gtPhone ? 'md' : 'sm',
    style: {color: t.palette.white},
  } as const

  return (
    <>
      {index > 0 && (
        <Button
          {...buttonProps}
          onPress={() => onSelect(index - 1)}
          style={[a.absolute, styles.leftBtn, styles.blurredBackdrop]}
          label={l`Previous image`}>
          <ChevronLeftIcon {...iconProps} />
        </Button>
      )}
      {index < count - 1 && (
        <Button
          {...buttonProps}
          onPress={() => onSelect(index + 1)}
          style={[a.absolute, styles.rightBtn, styles.blurredBackdrop]}
          label={l`Next image`}>
          <ChevronRightIcon {...iconProps} />
        </Button>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  leftBtn: {
    left: 20,
    right: 'auto',
    top: '50%',
  },
  rightBtn: {
    right: 20,
    left: 'auto',
    top: '50%',
  },
  blurredBackdrop: {
    backgroundColor: '#00000077',
    // @ts-expect-error web only -sfn
    backdropFilter: 'blur(10px)',
  },
  blurredBackdropHover: {
    backgroundColor: '#00000088',
  },
})
