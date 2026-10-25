import { Stack, TextInput, Group, Button, Text, SegmentedControl } from '@mantine/core'
import { useField } from '@mantine/form'
import { CORE_TYPE, CreateConfigProfileCommand, TCoreType } from '@remnawave/backend-contract'
import { encode } from '@stablelib/base64'
import { generateKeyPair } from '@stablelib/x25519'
import { t } from 'i18next'
import { useState } from 'react'
import { generatePath, NavigateFunction } from 'react-router'

import { queryClient } from '@shared/api'
import { useCreateConfigProfile } from '@shared/api/hooks/config-profiles/config-profiles.mutation.hooks'
import { QueryKeys } from '@shared/api/hooks/keys-factory'
import { ROUTES } from '@shared/constants/routes'

interface IProps {
    onClose: () => void
    navigate: NavigateFunction
}

const generateDefaultConfig = () => {
    const randomNumber = Math.floor(Math.random() * 999999) + 1

    return {
        log: {
            loglevel: 'info'
        },
        inbounds: [
            {
                tag: `Shadowsocks_${randomNumber}`,
                port: 1234,
                protocol: 'shadowsocks',
                settings: {
                    clients: [],
                    method: 'chacha20-ietf-poly1305',
                    network: 'tcp,udp'
                },
                sniffing: {
                    enabled: true,
                    destOverride: ['http', 'tls', 'quic']
                }
            }
        ],
        outbounds: [
            {
                protocol: 'freedom',
                tag: 'DIRECT'
            },
            {
                protocol: 'blackhole',
                tag: 'BLOCK'
            }
        ],
        routing: {
            rules: []
        }
    }
}

const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min

const generateDefaultAwgConfig = () => {
    const randomNumber = Math.floor(Math.random() * 999999) + 1
    const headers = new Set<number>()

    while (headers.size < 4) {
        headers.add(randomInt(5, 2_147_483_647))
    }

    const [h1, h2, h3, h4] = [...headers].map(String)
    const s1 = randomInt(15, 150)
    let s2 = randomInt(15, 150)

    // S1 + 56 must not be equal to S2, otherwise handshake packets become distinguishable
    if (s1 + 56 === s2) s2 += 1

    return {
        interfaces: [
            {
                tag: `AmneziaWG_${randomNumber}`,
                listenPort: randomInt(40_000, 60_000),
                privateKey: encode(generateKeyPair().secretKey),
                address: `10.${randomInt(1, 254)}.0.1/16`,
                mtu: 1280,
                clientDns: ['1.1.1.1', '1.0.0.1'],
                clientAllowedIps: ['0.0.0.0/0', '::/0'],
                persistentKeepalive: 25,
                obfuscation: {
                    jc: randomInt(3, 6),
                    jmin: 40,
                    jmax: 70,
                    s1,
                    s2,
                    h1,
                    h2,
                    h3,
                    h4
                }
            }
        ]
    }
}

export const CreateConfigProfileContent = (props: IProps) => {
    const { onClose, navigate } = props

    const [coreType, setCoreType] = useState<TCoreType>(CORE_TYPE.XRAY)

    const handleUpdate = async () => {
        await queryClient.refetchQueries({
            queryKey: QueryKeys.configProfiles.getConfigProfiles.queryKey
        })
    }

    const nameField = useField<CreateConfigProfileCommand.RequestBody['name']>({
        initialValue: '',
        validateOnChange: true,
        validate: (value) => {
            const result = CreateConfigProfileCommand.RequestBodySchema.omit({
                config: true,
                coreType: true
            }).safeParse({ name: value })
            return result.success ? null : result.error.issues[0]?.message
        }
    })
    const { mutate: createConfigProfile, isPending } = useCreateConfigProfile({
        mutationFns: {
            onSuccess: (data) => {
                onClose()

                handleUpdate()
                navigate(
                    generatePath(ROUTES.DASHBOARD.MANAGEMENT.CONFIG_PROFILE_BY_UUID, {
                        uuid: data.uuid
                    })
                )
            }
        }
    })

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault()
                createConfigProfile({
                    variables: {
                        name: nameField.getValue(),
                        coreType,
                        config:
                            coreType === CORE_TYPE.AMNEZIAWG
                                ? generateDefaultAwgConfig()
                                : generateDefaultConfig()
                    }
                })
            }}
        >
            <Stack gap="md">
                <Text size="sm">
                    {t(
                        'config-profiles-header-action-buttons.feature.create-a-new-config-profile-by-entering-a-name-below'
                    )}
                    <br />

                    {coreType === CORE_TYPE.AMNEZIAWG
                        ? t(
                              'config-profiles-header-action-buttons.feature.you-can-customize-amneziawg-config-after-creation'
                          )
                        : t(
                              'config-profiles-header-action-buttons.feature.you-can-customize-xray-config-after-creation'
                          )}
                </Text>
                <SegmentedControl
                    data={[
                        { label: 'Xray', value: CORE_TYPE.XRAY },
                        { label: 'AmneziaWG', value: CORE_TYPE.AMNEZIAWG }
                    ]}
                    fullWidth
                    onChange={(value) => setCoreType(value as TCoreType)}
                    value={coreType}
                />
                <TextInput
                    data-autofocus
                    label={t('config-profiles-header-action-buttons.feature.profile-name')}
                    placeholder={t(
                        'config-profiles-header-action-buttons.feature.enter-profile-name'
                    )}
                    required
                    {...nameField.getInputProps()}
                />
                <Group justify="flex-end">
                    <Button color="gray" onClick={onClose} variant="light">
                        {t('common.action.cancel')}
                    </Button>

                    <Button color="teal" loading={isPending} type="submit">
                        {t('common.action.create')}
                    </Button>
                </Group>
            </Stack>
        </form>
    )
}
