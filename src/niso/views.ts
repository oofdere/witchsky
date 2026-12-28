import {device} from '#/storage'

/**
 * What niso can draw over the page to find faults with. Only an app that is
 * built with niso's `dev-views` has it, and no browser does.
 */
type NisoViews = {
  names: string[]
  isShown(name: string): boolean
  /** Throws for a name it doesn't have. */
  show(name: string, on: boolean): void
}

export const nisoViews = (globalThis as {nisoViews?: NisoViews}).nisoViews

/** Turns on what the user chose when the app was last open. */
export function showChosenNisoViews() {
  for (const name of device.get(['nisoViews']) ?? []) {
    if (nisoViews?.names.includes(name)) nisoViews.show(name, true)
  }
}
