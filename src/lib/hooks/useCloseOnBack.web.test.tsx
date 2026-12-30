/** @jest-environment jsdom */

import {flushSync} from 'react-dom'
import {createRoot} from 'react-dom/client'

import {useCloseOnBack} from './useCloseOnBack.web'

const wait = (ms = 150) => new Promise(done => setTimeout(done, ms))

const root = createRoot(document.createElement('div'))
const onPop = jest.fn()

function Layer({onClose}: {onClose: () => void}) {
  useCloseOnBack(true, onClose)
  return null
}

/** What is open, by name. Going back closes one unless it is in `asks`. */
let open: string[] = []
let closed: string[] = []
let asks: string[] = []

async function show(names: string[]) {
  open = names
  flushSync(() =>
    root.render(
      open.map(name => (
        <Layer
          key={name}
          onClose={() => {
            closed.push(name)
            if (!asks.includes(name)) void show(open.filter(n => n !== name))
          }}
        />
      )),
    ),
  )
  await wait()
}

async function back() {
  history.back()
  await wait(250)
}

beforeAll(() => {
  window.addEventListener('popstate', onPop)
})

beforeEach(async () => {
  asks = []
  await show([])
  history.pushState({id: 'first'}, '', '/first')
  history.pushState({id: 'page'}, '', '/page')
  await wait()
  closed = []
  onPop.mockClear()
})

test('closes what was opened last and stays on the page', async () => {
  await show(['composer', 'menu'])
  await back()
  expect(closed).toEqual(['menu'])
  await back()
  expect(closed).toEqual(['menu', 'composer'])
  expect(location.pathname).toBe('/page')
  expect(onPop).not.toHaveBeenCalled()
  await back()
  expect(location.pathname).toBe('/first')
  expect(onPop).toHaveBeenCalledTimes(1)
})

test('leaves nothing behind when closed another way', async () => {
  await show(['menu'])
  await show([])
  expect(onPop).not.toHaveBeenCalled()
  await back()
  expect(location.pathname).toBe('/first')
})

test('asks again when something stays open', async () => {
  asks = ['composer']
  await show(['composer'])
  await back()
  await back()
  expect(closed).toEqual(['composer', 'composer'])
  expect(location.pathname).toBe('/page')
})

test('takes no extra step after a link in a menu', async () => {
  await show(['menu'])
  void show([])
  history.pushState({id: 'next'}, '', '/next')
  await wait()
  expect(location.pathname).toBe('/next')
  await back()
  expect(location.pathname).toBe('/page')
  await back()
  expect(location.pathname).toBe('/first')
})

test('keeps a page change made while something closes', async () => {
  await show(['menu'])
  void show([])
  await wait(51)
  history.pushState({id: 'next'}, '', '/next')
  await wait(250)
  expect(location.pathname).toBe('/next')
  await back()
  expect(location.pathname).toBe('/page')
})

test('goes back one page from the app with something open', async () => {
  await show(['menu'])
  void show([])
  history.go(-1)
  await wait(250)
  expect(location.pathname).toBe('/first')
})

test('closes what was open before the page got its id', async () => {
  history.pushState(null, '', '/start')
  await show(['composer'])
  history.replaceState({id: 'start'}, '', '/start')
  await back()
  expect(closed).toEqual(['composer'])
  expect(onPop).not.toHaveBeenCalled()
  expect(history.state).toEqual({id: 'start'})
  await back()
  expect(location.pathname).toBe('/page')
})

test('keeps what the page did to its own entry', async () => {
  await show(['menu'])
  history.replaceState({id: 'page'}, '', '/page?tab=2')
  await show([])
  await wait(250)
  expect(location.search).toBe('?tab=2')
  expect(history.state).toEqual({id: 'page'})
})
