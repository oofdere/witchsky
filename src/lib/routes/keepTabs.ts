import {
  type NavigationAction,
  type ParamListBase,
  type Router,
  StackActions,
  type StackNavigationState,
} from '@react-navigation/native'

/**
 * How many tabs stay mounted while another one is in front, Home not counted if
 * it is at the bottom. Each takes some ten megabytes in niso, so of three only
 * the two left last stay.
 */
export const MAX_KEPT_TABS = 2

const TAB_ROUTES = ['Home', 'Search', 'Messages', 'Notifications', 'Profile']
const TAB_KEY_PREFIX = 'tab:'

type State<Screens extends ParamListBase> = StackNavigationState<Screens>
type Route = {key: string; name: string; params?: object}
type TabPress = {name: string; params?: object}

/**
 * Makes the web's one stack behave like the native app's tabs: going to a tab
 * brings back the screen it had, and going back leaves a tab for what is at the
 * bottom of the stack, usually Home, never for a tab visited before.
 *
 * The screens up to `index` are the ones to go back through: the bottom, what
 * was opened from it, then one tab and what was opened from that. The tabs that
 * were left follow after `index`, the latest first. There they stay mounted but
 * hidden like any other screen that isn't focused, and React Navigation leaves
 * them out of the browser's history.
 *
 * Going to a tab is a `navigate` with `pop`. A screen that was merely pushed,
 * e.g. search results or one's own profile from a post, is no tab.
 */
export function keepTabs<
  Screens extends ParamListBase,
  Action extends NavigationAction,
>(
  original: Router<State<Screens>, Action>,
): Partial<Router<State<Screens>, Action>> {
  return {
    getStateForAction(state, action, options) {
      const open = state.routes.slice(0, state.index + 1)
      const kept = state.routes.slice(state.index + 1)
      const run = (routes: typeof open, next: NavigationAction = action) =>
        original.getStateForAction(
          {...state, index: routes.length - 1, routes},
          next as Action,
          options,
        )

      let next: ReturnType<typeof run>
      const press = getTabPress(action)
      if (press) {
        const {name, params} = press
        const isPressed = (route: Route) => isSameTab(route, press)
        const index = open.findLastIndex(
          (route, i) => (i === 0 || isTab(route)) && isPressed(route),
        )
        const firstTab = open.findIndex(
          (route, i) => i > 0 && isTab(route) && route.name !== 'Home',
        )
        const below = open.slice(
          0,
          index >= 0 ? index : firstTab > 0 ? firstTab : open.length,
        )
        const pressed = index >= 0 ? open[index] : kept.find(isPressed)
        next = pressed
          ? run([...below, pressed])
          : markLast(run(below, StackActions.push(name, params)))
      } else {
        switch (action.type) {
          case 'REPLACE': {
            next = run(open)
            // Search replaces itself to clear what was searched for
            const last = next?.routes.at(-1)
            if (isTab(open[state.index]) && last?.name === open.at(-1)?.name) {
              next = markLast(next)
            }
            break
          }
          case 'NAVIGATE':
          case 'PUSH':
          case 'POP':
          case 'POP_TO':
          case 'POP_TO_TOP':
          case 'GO_BACK':
            next = run(open)
            break
          case 'RESET': {
            next = original.getStateForAction(state, action, options)
            // Only the browser's back and forward bring a whole state
            if (next?.stale !== false) return next
            next = {...next, routes: next.routes.slice(0, next.index + 1)}
            break
          }
          default:
            return original.getStateForAction(state, action, options)
        }
      }

      if (next?.stale !== false) return next
      const {routes} = next
      const left = [...open.slice(1).filter(isTab).reverse(), ...kept].filter(
        tab => !routes.some(route => isTab(route) && route.name === tab.name),
      )
      return {
        ...next,
        index: routes.length - 1,
        routes: [...routes, ...left.slice(0, MAX_KEPT_TABS)],
      }
    },
  }
}

function getTabPress(action: NavigationAction) {
  if (action.type !== 'NAVIGATE') return
  const payload: Partial<TabPress & {pop: boolean}> = action.payload ?? {}
  const {name, params, pop} = payload
  if (pop && name && TAB_ROUTES.includes(name)) return {name, params}
}

function isTab(route: Route) {
  return route.key.startsWith(TAB_KEY_PREFIX)
}

/** Someone else's profile is not the profile tab. */
function isSameTab(route: Route, press: TabPress) {
  if (route.name !== press.name) return false
  if (route.name !== 'Profile') return true
  const shown: {name?: string} = route.params ?? {}
  const pressed: {name?: string} = press.params ?? {}
  return shown.name === pressed.name
}

function markLast<T extends {routes: {key?: string}[]} | null>(state: T): T {
  if (!state) return state
  const last = state.routes[state.routes.length - 1]
  return {
    ...state,
    routes: [
      ...state.routes.slice(0, -1),
      {...last, key: TAB_KEY_PREFIX + last.key},
    ],
  }
}
