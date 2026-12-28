import {useState} from 'react'

import * as SettingsList from '#/screens/Settings/components/SettingsList'
import * as Toggle from '#/components/forms/Toggle'
import {CodeBrackets_Stroke2_Corner0_Rounded as CodeBracketsIcon} from '#/components/icons/Code'
import {nisoViews} from '#/niso/views'
import {device, useStorage} from '#/storage'

const LABELS: Record<string, string> = {
  taps: 'Tap targets',
  frames: 'Frame numbers',
}

/** Switches for the views of niso, where the app is built with them. */
export function NisoDeveloperSettings() {
  const [isOpen, setIsOpen] = useState(false)
  const [chosen = [], setChosen] = useStorage(device, ['nisoViews'])

  if (!nisoViews) return null
  const views = nisoViews

  return (
    <>
      <SettingsList.PressableItem
        onPress={() => setIsOpen(open => !open)}
        label="Developer">
        <SettingsList.ItemIcon icon={CodeBracketsIcon} />
        <SettingsList.ItemText>Developer</SettingsList.ItemText>
      </SettingsList.PressableItem>
      {isOpen &&
        views.names.map(name => {
          const label = LABELS[name] ?? name
          return (
            <Toggle.Item
              key={name}
              name={`niso_view_${name}`}
              label={label}
              value={chosen.includes(name)}
              onChange={on => {
                views.show(name, on)
                const others = chosen.filter(other => other !== name)
                setChosen(on ? [...others, name] : others)
              }}>
              <SettingsList.Item>
                <SettingsList.ItemText>{label}</SettingsList.ItemText>
                <Toggle.Platform />
              </SettingsList.Item>
            </Toggle.Item>
          )
        })}
    </>
  )
}
