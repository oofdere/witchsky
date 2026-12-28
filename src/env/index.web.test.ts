afterEach(() => {
  jest.restoreAllMocks()
  jest.resetModules()
})

it.each([
  [
    'Chrome',
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36',
    false,
  ],
  [
    'Firefox',
    'Mozilla/5.0 (Android 15; Mobile; rv:147.0) Gecko/147.0 Firefox/147.0',
    false,
  ],
  [
    'niso',
    'Mozilla/5.0 (Android 10; Mobile; rv:109.0) Gecko/20100101 niso/0.1.0',
    true,
  ],
])('tells niso from a browser: %s', async (_, userAgent, isNiso) => {
  jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  window.matchMedia = jest.fn().mockReturnValue({matches: false})
  const env = await import('./index.web')
  expect(env.IS_NISO).toBe(isNiso)
  expect(env.IS_WEB).toBe(true)
})
