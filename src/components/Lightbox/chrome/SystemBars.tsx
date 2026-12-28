import {NavigationBar} from 'expo-navigation-bar'
import {StatusBar} from 'expo-status-bar'

export function SystemBars({hidden}: {hidden: boolean}) {
  return (
    <>
      <StatusBar animated style="light" hidden={hidden} />
      <NavigationBar style="light" hidden={false} />
    </>
  )
}
