import {
  CommonActions,
  type NavigationAction,
  type ParamListBase,
  type Router,
  StackActions,
  type StackNavigationState,
  StackRouter,
} from '@react-navigation/native'

import {keepTabs, MAX_KEPT_TABS} from '#/lib/routes/keepTabs'

type State = StackNavigationState<ParamListBase>

const options = {
  routeNames: [
    'Home',
    'Search',
    'Messages',
    'Notifications',
    'Profile',
    'PostThread',
  ],
  routeParamList: {},
  routeGetIdList: {},
}
const original = StackRouter({}) as Router<State, NavigationAction>
const router = {...original, ...keepTabs(original)}

const press = (name: string, params?: object) =>
  CommonActions.navigate(name, params, {pop: true})
const me = press('Profile', {name: 'me.test'})
const post = StackActions.push('PostThread')
const back = CommonActions.goBack()

function start(name = 'Home', params?: object): State {
  return router.getRehydratedState({routes: [{name, params}]}, options)
}

function run(state: State, ...actions: NavigationAction[]): State {
  return actions.reduce((current, action) => {
    const next = router.getStateForAction(current, action, options)
    if (!next) throw new Error(`Not handled: ${action.type}`)
    return next.stale === false
      ? next
      : router.getRehydratedState(next, options)
  }, state)
}

const names = (routes: State['routes']) => routes.map(route => route.name)
const open = (state: State) => names(state.routes.slice(0, state.index + 1))
const kept = (state: State) => names(state.routes.slice(state.index + 1))
const current = (state: State) => state.routes[state.index]

describe('keepTabs', () => {
  it('brings a tab back after Home, as the same screen', () => {
    const first = run(start(), press('Notifications'))
    const home = run(first, press('Home'))
    expect(open(home)).toEqual(['Home'])
    expect(kept(home)).toEqual(['Notifications'])

    const again = run(home, press('Notifications'))
    expect(open(again)).toEqual(['Home', 'Notifications'])
    expect(kept(again)).toEqual([])
    expect(current(again).key).toBe(current(first).key)
  })

  it('goes back from any tab to Home, and no further', () => {
    const tabs = run(start(), press('Notifications'), press('Search'), me)
    expect(open(tabs)).toEqual(['Home', 'Profile'])

    const home = run(tabs, back)
    expect(open(home)).toEqual(['Home'])
    expect(kept(home)).toEqual(['Profile', 'Search', 'Notifications'])
    expect(router.getStateForAction(home, back, options)).toBeNull()
  })

  it('goes back from a post to the tab it was opened in', () => {
    const state = run(start(), press('Search'), press('Notifications'), post)
    expect(open(run(state, back))).toEqual(['Home', 'Notifications'])
    expect(open(run(state, back, back))).toEqual(['Home'])
  })

  it('goes back from a tab to what was open in Home', () => {
    const state = run(start(), post, press('Notifications'), press('Search'))
    expect(open(state)).toEqual(['Home', 'PostThread', 'Search'])
    expect(open(run(state, back))).toEqual(['Home', 'PostThread'])
  })

  it('returns to the top of a tab from a post in it', () => {
    const tab = run(start(), press('Notifications'))
    const state = run(tab, post, press('Notifications'))
    expect(open(state)).toEqual(['Home', 'Notifications'])
    expect(current(state).key).toBe(current(tab).key)
    expect(kept(state)).toEqual([])
  })

  it('goes back to the address the app was opened at', () => {
    const state = run(
      start('PostThread'),
      press('Notifications'),
      press('Home'),
    )
    expect(open(state)).toEqual(['PostThread', 'Home'])
    expect(open(run(state, press('Search')))).toEqual([
      'PostThread',
      'Home',
      'Search',
    ])
    expect(open(run(state, back))).toEqual(['PostThread'])
  })

  it('uses the tab that the app was opened at', () => {
    const first = start('Notifications')
    const state = run(first, press('Search'), press('Notifications'))
    expect(open(state)).toEqual(['Notifications'])
    expect(current(state).key).toBe(current(first).key)
    expect(kept(state)).toEqual(['Search'])
  })

  it('does not take pushed screens for tabs', () => {
    const results = StackActions.push('Search', {q: 'cats'})
    const state = run(start(), results, press('Notifications'))
    expect(open(state)).toEqual(['Home', 'Search', 'Notifications'])
    expect(kept(run(state, back, back))).toEqual(['Notifications'])
  })

  it('keeps someone else’s profile apart from the profile tab', () => {
    const other = StackActions.push('Profile', {name: 'other.test'})
    const tab = run(start(), me)
    const state = run(tab, press('Home'), other, me)
    expect(open(state)).toEqual(['Home', 'Profile', 'Profile'])
    expect(current(state).key).toBe(current(tab).key)
    expect(current(state).params).toEqual({name: 'me.test'})
  })

  it('still knows Search as a tab after it was cleared', () => {
    const state = run(
      start(),
      press('Search'),
      StackActions.replace('Search', {}),
      press('Notifications'),
    )
    expect(open(state)).toEqual(['Home', 'Notifications'])
    expect(kept(state)).toEqual(['Search'])
  })

  it('lets go of the tab left longest ago', () => {
    const state = run(
      start(),
      press('Notifications'),
      press('Search'),
      press('Messages'),
      me,
      press('Home'),
    )
    expect(kept(state)).toEqual(
      ['Profile', 'Messages', 'Search', 'Notifications'].slice(
        0,
        MAX_KEPT_TABS,
      ),
    )
  })

  it('takes the open screens from the browser’s history, not the kept ones', () => {
    const before = run(start(), press('Notifications'))
    const now = run(before, press('Search'), press('Home'))
    const forward = run(now, CommonActions.reset(before))
    expect(open(forward)).toEqual(['Home', 'Notifications'])
    expect(kept(forward)).toEqual(['Search'])
  })

  it('keeps nothing after a reset', () => {
    const state = run(start(), press('Notifications'), press('Home'))
    const next = run(
      state,
      CommonActions.reset({index: 0, routes: [{name: 'Home'}]}),
    )
    expect(names(next.routes)).toEqual(['Home'])
  })

  it('changes the parameters of a hidden tab in place', () => {
    const state = run(start(), press('Search'), press('Home'))
    const next = run(state, {
      ...CommonActions.setParams({q: 'cats'}),
      source: state.routes[1].key,
    })
    expect(open(next)).toEqual(['Home'])
    expect(next.routes[1].params).toEqual({q: 'cats'})
  })
})
