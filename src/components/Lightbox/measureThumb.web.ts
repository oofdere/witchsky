import {
  type AnimatedRef,
  type MeasuredDimensions,
} from 'react-native-reanimated'

/**
 * React Native Web's `measure` answers later, the DOM right away.
 */
export function measureThumb(
  thumbRef: AnimatedRef | null | undefined,
): MeasuredDimensions | null {
  const element = thumbRef?.current as unknown as HTMLElement | null | undefined
  if (!element?.isConnected) return null
  const {left, top, width, height} = element.getBoundingClientRect()
  // Views that aren't shown measure as all zeros.
  if (!width || !height) return null
  return {x: left, y: top, width, height, pageX: left, pageY: top}
}
