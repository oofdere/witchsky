import {createContext, useContext, useState} from 'react'

export const RowStateContext = createContext<Map<string, boolean> | null>(null)

/**
 * A switch that a list row keeps when the row leaves the page and comes back,
 * for what the user opened in it. Outside of a list it is plain state.
 */
export function useRowState(
  name: string,
): [boolean, (value: boolean | ((prev: boolean) => boolean)) => void] {
  const kept = useContext(RowStateContext)
  const [value, setValue] = useState(() => kept?.get(name) ?? false)

  return [
    value,
    next => {
      const result = typeof next === 'function' ? next(value) : next
      kept?.set(name, result)
      setValue(result)
    },
  ]
}
