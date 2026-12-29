import {createContext, useContext, useState} from 'react'

/** What a row keeps, by name. */
export type RowState = Map<string, {current: unknown}>

export const RowStateContext = createContext<RowState | null>(null)

/**
 * A ref that a list row keeps when the row leaves the page and comes back.
 * Outside of a list it is a plain ref.
 */
export function useRowRef<T>(name: string, initial: T): {current: T} {
  const row = useContext(RowStateContext)
  const [ref] = useState(() => {
    const kept = row?.get(name) ?? {current: initial}
    row?.set(name, kept)
    return kept as {current: T}
  })
  return ref
}

/** The same for a switch, for what the user opened in the row. */
export function useRowState(
  name: string,
): [boolean, (value: boolean | ((prev: boolean) => boolean)) => void] {
  const kept = useRowRef(name, false)
  const [value, setValue] = useState(kept.current)

  return [
    value,
    next => {
      kept.current = typeof next === 'function' ? next(value) : next
      setValue(kept.current)
    },
  ]
}
