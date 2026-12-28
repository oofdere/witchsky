import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {IMAGE_FORMATS} from '#/lib/media/image-formats'
import {useDownloadFormat} from '#/state/preferences/download-format'
import {ArrowOutOfBox_Stroke2_Corner0_Rounded as ShareIcon} from '#/components/icons/ArrowOutOfBox'
import {ChevronRight_Stroke2_Corner0_Rounded as ChevronRightIcon} from '#/components/icons/Chevron'
import {DotGrid3x1_Stroke2_Corner0_Rounded as EllipsisIcon} from '#/components/icons/DotGrid'
import {Download_Stroke2_Corner0_Rounded as DownloadIcon} from '#/components/icons/Download'
import * as Menu from '#/components/Menu'
import {CircleChromeButton} from './CircleChromeButton'

type Props = {
  onPressShare: () => void
  onPressSave: (format: string) => void
}

export function ImageMenu({onPressShare, onPressSave}: Props) {
  const {t: l} = useLingui()
  const downloadFormat = useDownloadFormat() ?? 'original'

  return (
    <Menu.Root>
      <Menu.Trigger label={l`Image options`}>
        {({props}) => (
          <View>
            <CircleChromeButton
              {...props}
              accessible={false}
              icon={EllipsisIcon}
              iconStyle={{transform: [{rotate: '90deg'}]}}
              label={l`Image options`}
            />
          </View>
        )}
      </Menu.Trigger>
      <Menu.Outer>
        <Menu.Group>
          <Menu.Item label={l`Share image`} onPress={onPressShare}>
            <Menu.ItemText>
              <Trans>Share image</Trans>
            </Menu.ItemText>
            <Menu.ItemIcon icon={ShareIcon} position="right" />
          </Menu.Item>
          <Menu.Item
            label={l`Download image`}
            onPress={() => onPressSave(downloadFormat)}>
            <Menu.ItemText>
              <Trans>Download image</Trans>
            </Menu.ItemText>
            <Menu.ItemIcon icon={DownloadIcon} position="right" />
          </Menu.Item>
          <Menu.Submenu
            label={l`Download formats`}
            trigger={
              <>
                <Menu.ItemIcon icon={DownloadIcon} />
                <Menu.ItemText>
                  <Trans>Download formats</Trans>
                </Menu.ItemText>
                <Menu.ItemIcon icon={ChevronRightIcon} position="right" />
              </>
            }>
            <Menu.Group>
              {IMAGE_FORMATS.filter(({value}) => value !== downloadFormat).map(
                ({label, value}) => (
                  <Menu.Item
                    key={value}
                    label={label}
                    onPress={() => onPressSave(value)}>
                    <Menu.ItemText>{label}</Menu.ItemText>
                    <Menu.ItemIcon icon={DownloadIcon} position="right" />
                  </Menu.Item>
                ),
              )}
            </Menu.Group>
          </Menu.Submenu>
        </Menu.Group>
      </Menu.Outer>
    </Menu.Root>
  )
}
