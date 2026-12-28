import {Children, useImperativeHandle, useState} from 'react'
import {View} from 'react-native'
import {GestureDetector, usePanGesture} from 'react-native-gesture-handler'
import {
  type PagerViewOnPageSelectedEvent,
  type PagerViewProps,
  type PageScrollStateChangedNativeEvent,
} from 'react-native-pager-view'
import Animated, {
  measure,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type WithSpringConfig,
} from 'react-native-reanimated'
import {scheduleOnRN} from 'react-native-worklets'

import {atoms as a} from '#/alf'

const SETTLE_SPRING: WithSpringConfig = {
  mass: 1,
  damping: 40,
  stiffness: 350,
  overshootClamping: true,
}
/**
 * Releases faster than this (px/s) go to the next page in that direction,
 * slower ones to the nearest page.
 */
const FLING_VELOCITY = 200
/**
 * How closely the pages follow the finger past the first and the last one.
 */
const OVERDRAG_FOLLOW = 0.3

/**
 * The part of react-native-pager-view that the lightbox uses, for the web.
 */
export default function PagerView({
  ref,
  children,
  initialPage = 0,
  scrollEnabled = true,
  onPageSelected,
  onPageScrollStateChanged,
  style,
}: Pick<
  PagerViewProps,
  | 'children'
  | 'initialPage'
  | 'scrollEnabled'
  | 'onPageSelected'
  | 'onPageScrollStateChanged'
  | 'overdrag'
  | 'style'
> & {ref?: React.Ref<{setPage: (page: number) => void}>}) {
  const pages = Children.toArray(children)
  const lastPage = pages.length - 1
  const [page, setPage] = useState(initialPage)
  const containerRef = useAnimatedRef<View>()
  /** In pages, so that a resize needs no correction. */
  const position = useSharedValue(initialPage)
  const dragStart = useSharedValue(initialPage)

  const onScrollState = (pageScrollState: 'idle' | 'dragging' | 'settling') => {
    void onPageScrollStateChanged?.({
      nativeEvent: {pageScrollState},
    } as PageScrollStateChangedNativeEvent)
  }

  const onSettle = (nextPage: number) => {
    onScrollState('settling')
    if (nextPage !== page) {
      setPage(nextPage)
      void onPageSelected?.({
        nativeEvent: {position: nextPage},
      } as PagerViewOnPageSelectedEvent)
    }
  }

  const settle = (nextPage: number, velocity: number) => {
    'worklet'
    position.set(
      withSpring(nextPage, {...SETTLE_SPRING, velocity}, finished => {
        if (finished) {
          scheduleOnRN(onScrollState, 'idle')
        }
      }),
    )
    scheduleOnRN(onSettle, nextPage)
  }

  useImperativeHandle(ref, () => ({
    setPage: nextPage => {
      if (scrollEnabled && nextPage >= 0 && nextPage <= lastPage) {
        settle(nextPage, 0)
      }
    },
  }))

  const pan = usePanGesture({
    enabled: !!scrollEnabled && lastPage > 0,
    activeOffsetX: [-10, 10],
    maxPointers: 1,
    onActivate: () => {
      'worklet'
      dragStart.set(position.get())
      scheduleOnRN(onScrollState, 'dragging')
    },
    onUpdate: e => {
      'worklet'
      const width = measure(containerRef)?.width
      if (!width) return
      const next = dragStart.get() - e.translationX / width
      const inRange = Math.min(Math.max(next, 0), lastPage)
      position.set(inRange + (next - inRange) * OVERDRAG_FOLLOW)
    },
    onDeactivate: e => {
      'worklet'
      const width = measure(containerRef)?.width || 1
      const current = position.get()
      let next = Math.round(current)
      if (Math.abs(e.velocityX) > FLING_VELOCITY) {
        next =
          e.velocityX < 0 ? Math.floor(current) + 1 : Math.ceil(current) - 1
      }
      settle(Math.min(Math.max(next, 0), lastPage), -e.velocityX / width)
    },
  })

  const stripStyle = useAnimatedStyle(() => ({
    transform: [{translateX: `${-position.get() * 100}%`}],
  }))

  return (
    <GestureDetector gesture={pan}>
      <View ref={containerRef} style={[style, a.overflow_hidden]}>
        <Animated.View style={[a.absolute, a.inset_0, stripStyle]}>
          {pages.map((child, i) => (
            <View
              key={i}
              style={[a.absolute, a.h_full, a.w_full, {left: `${i * 100}%`}]}>
              {/* The neighbours are loaded before a swipe shows them. */}
              {Math.abs(i - page) <= 1 && child}
            </View>
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  )
}
