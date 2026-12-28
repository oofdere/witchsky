import {useCallback, useEffect, useRef} from 'react'
import {type ScrollView, StyleSheet, View} from 'react-native'
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import {useLingui} from '@lingui/react/macro'

import {getShapeStyle} from '#/lib/shapes'
import {userStyle} from '#/lib/userstyles'
import {useEnableSquareButtons} from '#/state/preferences/enable-square-buttons'
import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Text} from '#/components/Typography'
import {PressableWithHover} from '../util/PressableWithHover'
import {DraggableScrollView} from './DraggableScrollView'

export interface TabBarProps {
  testID?: string
  selectedPage: number
  items: string[]
  /** Unread status by tab index. */
  unread?: boolean[]
  align?: 'center' | 'left'
  indicatorColor?: string
  backgroundColor?: string

  onSelect?: (index: number) => void
  onPressSelected?: (index: number) => void

  /** Where the pages have no swiping, there is no progress to follow. */
  dragProgress?: SharedValue<number>
  dragState?: SharedValue<'idle' | 'dragging' | 'settling'>
  transparent?: boolean // Ignored on web.
}

// How much of the previous/next item we're showing
// to give the user a hint there's more to scroll.
const OFFSCREEN_ITEM_WIDTH = 20

export function TabBar({
  testID,
  selectedPage,
  items,
  unread,
  align = 'center',
  onSelect,
  onPressSelected,
  dragProgress,
  dragState,
}: TabBarProps) {
  const t = useTheme()
  const {t: l} = useLingui()
  const cornerShape = useEnableSquareButtons()
  const scrollElRef = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const itemRefs = useRef<Array<Element>>([])
  const indicatorRefs = useRef<Array<HTMLElement>>([])
  const {gtMobile} = useBreakpoints()
  const styles = gtMobile ? desktopStyles : mobileStyles

  useEffect(() => {
    // On the web, the primary interaction is tapping.
    // Scrolling under tap feels disorienting so only adjust the scroll offset
    // when tapping on an item out of view--and we adjust by almost an entire page.
    const parent = scrollElRef.current?.getScrollableNode?.() as unknown as
      HTMLElement | undefined
    if (!parent) {
      return
    }
    const parentRect = parent.getBoundingClientRect()
    if (!parentRect) {
      return
    }
    const {
      left: parentLeft,
      right: parentRight,
      width: parentWidth,
    } = parentRect
    const child = itemRefs.current[selectedPage]
    if (!child) {
      return
    }
    const childRect = child.getBoundingClientRect?.()
    if (!childRect) {
      return
    }
    const {left: childLeft, right: childRight, width: childWidth} = childRect
    let dx = 0
    if (childRight >= parentRight) {
      dx += childRight - parentRight
      dx += parentWidth - childWidth - OFFSCREEN_ITEM_WIDTH
    } else if (childLeft <= parentLeft) {
      dx -= parentLeft - childLeft
      dx -= parentWidth - childWidth - OFFSCREEN_ITEM_WIDTH
    }
    let x = parent.scrollLeft + dx
    x = Math.max(0, x)
    x = Math.min(x, parent.scrollWidth - parentWidth)
    if (dx !== 0) {
      parent.scroll({
        left: x,
        behavior: 'smooth',
      })
    }
  }, [scrollElRef, selectedPage, styles, align])

  const onPressItem = useCallback(
    (index: number) => {
      onSelect?.(index)
      if (index === selectedPage) {
        onPressSelected?.(index)
      }
    },
    [onSelect, selectedPage, onPressSelected],
  )

  return (
    <View
      {...{dataSet: {keyboardNavigationTabs: 'true'}}}
      testID={testID}
      style={[t.atoms.bg, styles.outer, userStyle('wsky-tabs')]}
      accessibilityRole="tablist">
      <DraggableScrollView
        testID={`${testID}-selector`}
        horizontal={true}
        showsHorizontalScrollIndicator={false}
        ref={scrollElRef}
        contentContainerStyle={styles.contentContainer}>
        {items.map((item, i) => {
          const selected = i === selectedPage
          return (
            <PressableWithHover
              testID={`${testID}-selector-${i}`}
              key={`${item}-${i}`}
              ref={node => {
                itemRefs.current[i] = node as any
              }}
              style={[
                styles.item,
                getShapeStyle(cornerShape, a.rounded_sm, a.rounded_sm),
                align === 'left' && leftAlignedStyles.item,
              ]}
              hoverStyle={t.atoms.bg_contrast_25}
              onPress={() => onPressItem(i)}
              aria-selected={selected}
              accessibilityLabel={unread?.[i] ? l`${item}, unread` : undefined}
              accessibilityHint=""
              accessibilityRole="tab">
              <View style={styles.itemInner}>
                <View
                  style={unread?.[i] !== undefined && {paddingHorizontal: 12}}>
                  <Text
                    emoji
                    testID={testID ? `${testID}-${item}` : undefined}
                    style={[
                      styles.itemText,
                      selected ? t.atoms.text : t.atoms.text_contrast_medium,
                      a.text_md,
                      a.font_semi_bold,
                      {lineHeight: 20},
                    ]}>
                    {item}
                    <View
                      ref={node => {
                        indicatorRefs.current[i] =
                          node as unknown as HTMLElement
                      }}
                      style={[
                        styles.itemIndicator,
                        selected && {
                          backgroundColor: t.palette.primary_500,
                        },
                      ]}
                    />
                  </Text>
                  {unread?.[i] && (
                    <View
                      aria-hidden
                      testID={testID ? `${testID}-unread-${i}` : undefined}
                      style={{
                        position: 'absolute',
                        top: 2,
                        right: 0,
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: t.palette.primary_500,
                      }}
                    />
                  )}
                </View>
              </View>
            </PressableWithHover>
          )
        })}
        {dragProgress && dragState && (
          <MovingIndicator
            dragProgress={dragProgress}
            dragState={dragState}
            indicatorRefs={indicatorRefs}
          />
        )}
      </DraggableScrollView>
      <View style={[t.atoms.border_contrast_low, styles.outerBottomBorder]} />
    </View>
  )
}

/** Takes the place of the selected tab's line while a finger moves the pages. */
function MovingIndicator({
  dragProgress,
  dragState,
  indicatorRefs,
}: {
  dragProgress: SharedValue<number>
  dragState: SharedValue<'idle' | 'dragging' | 'settling'>
  indicatorRefs: React.RefObject<Array<HTMLElement>>
}) {
  const t = useTheme()
  const ref = useRef<React.ComponentRef<typeof View>>(null)
  const places = useSharedValue<{x: number; width: number}[]>([])

  useAnimatedReaction(
    () => dragState.get() !== 'idle',
    (isMoving, wasMoving) => {
      if (isMoving === !!wasMoving) return
      const parent = (ref.current as unknown as HTMLElement).parentElement!
      const parentLeft = parent.getBoundingClientRect().left
      for (const indicator of indicatorRefs.current) {
        if (indicator) indicator.style.visibility = isMoving ? 'hidden' : ''
      }
      places.set(
        isMoving
          ? indicatorRefs.current.filter(Boolean).map(indicator => {
              const {left, width} = indicator.getBoundingClientRect()
              return {x: left - parentLeft, width}
            })
          : [],
      )
    },
  )

  const style = useAnimatedStyle(() => {
    const all = places.get()
    if (all.length < 2) return {opacity: 0, width: 0, transform: []}
    const indexes = all.map((_, i) => i)
    const progress = dragProgress.get()
    return {
      opacity: 1,
      width: interpolate(
        progress,
        indexes,
        all.map(place => place.width),
        'clamp',
      ),
      transform: [
        {
          translateX: interpolate(
            progress,
            indexes,
            all.map(place => place.x),
            'clamp',
          ),
        },
      ],
    }
  })

  return (
    <Animated.View
      ref={ref}
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 0,
          bottom: 0,
          height: 3,
          backgroundColor: t.palette.primary_500,
        },
        style,
      ]}
    />
  )
}

const desktopStyles = StyleSheet.create({
  outer: {
    flexDirection: 'row',
    width: 600,
  },
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: 0,
    backgroundColor: 'transparent',
  },
  item: {
    flexGrow: 1,
    alignItems: 'stretch',
    paddingTop: 14,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  itemInner: {
    alignItems: 'center',
    ...web({overflowX: 'hidden'}),
  },
  itemText: {
    textAlign: 'center',
    paddingBottom: 10 + 3,
  },
  itemIndicator: {
    position: 'absolute',
    bottom: 0,
    height: 3,
    left: '50%',
    transform: 'translateX(-50%)',
    minWidth: 45,
    width: '100%',
  },
  outerBottomBorder: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '100%',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
})

const mobileStyles = StyleSheet.create({
  outer: {
    flexDirection: 'row',
  },
  contentContainer: {
    flexGrow: 1,
    backgroundColor: 'transparent',
    paddingHorizontal: 6,
  },
  item: {
    flexGrow: 1,
    alignItems: 'stretch',
    paddingTop: 10,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  itemInner: {
    flexGrow: 1,
    alignItems: 'center',
    ...web({overflowX: 'hidden'}),
  },
  itemText: {
    textAlign: 'center',
    paddingBottom: 10 + 3,
  },
  itemIndicator: {
    position: 'absolute',
    bottom: 0,
    height: 3,
    left: '50%',
    transform: 'translateX(-50%)',
    minWidth: 45,
    width: '100%',
  },
  outerBottomBorder: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '100%',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
})

const leftAlignedStyles = StyleSheet.create({
  item: {
    flexGrow: 0,
    flexShrink: 0,
  },
})
