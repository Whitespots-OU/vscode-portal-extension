import type {SeverityTitleEmoji} from './Severity'
import type {TriageStatusTitle} from './TriageStatus'

import {ConfigurationTarget, type ExtensionContext, type SecretStorage, commands, window, workspace} from 'vscode'

import {CommandName, SETTINGS_KEY} from '@/package'
import {outputChannel} from '@/utils/OutputChannel'

export type Settings = {
  base: {
    token: string
    url: string
  }
  personalization: {
    highlight: boolean
  }
  filter: {
    maxFindings: number
    triageStatuses: TriageStatusTitle[]
    severity: SeverityTitleEmoji[]
  }
  runner: {
    path: string
  }
}

export interface SettingsMessage extends Settings {
  command: 'save_settings'
}

export const getSettings = (): Settings => {
  return workspace.getConfiguration(SETTINGS_KEY) as unknown as Settings
}

export const getPortalUrl = (): string => {
  const url = getSettings().base.url

  return url.endsWith('/') ? url.slice(0, -1) : url
}

const TOKEN_SECRET = `${ SETTINGS_KEY }.token`
const LEGACY_TOKEN_SETTING = 'base.token'

let secrets: SecretStorage | undefined
let token = ''

export const getToken = (): string => token

export const isConfigured = (): boolean => Boolean(getSettings().base.url && token)

const readToken = async () => {
  token = await secrets?.get(TOKEN_SECRET) ?? ''
}

export const storeToken = async (value: string) => {
  token = value

  if (value) await secrets?.store(TOKEN_SECRET, value)
  else await secrets?.delete(TOKEN_SECRET)
}

const legacyTokenScopes = () => {
  const inspected = workspace.getConfiguration(SETTINGS_KEY).inspect<string>(LEGACY_TOKEN_SETTING)

  return [
    {target: ConfigurationTarget.Workspace, value: inspected?.workspaceValue},
    {target: ConfigurationTarget.Global, value: inspected?.globalValue},
  ].filter(scope => scope.value)
}

export const moveLegacyToken = async () => {
  const scopes = legacyTokenScopes()

  if (!scopes.length) return

  await storeToken(scopes[0].value!)

  for (const {target} of scopes) {
    await workspace.getConfiguration(SETTINGS_KEY).update(LEGACY_TOKEN_SETTING, undefined, target)
      .then(undefined, (error: unknown) => outputChannel.appendLine(`Failed to remove the token from settings: ${ String(error) }`))
  }

  outputChannel.appendLine('Moved the portal token from settings to the secret storage')

  if (legacyTokenScopes().length) {
    window.showWarningMessage(`The portal token is now kept in VS Code's secret storage, but it is still in a settings file. Remove ${ SETTINGS_KEY }.${ LEGACY_TOKEN_SETTING } from it.`, OPEN_SETTINGS_JSON)
      .then(selection => {
        if (selection) commands.executeCommand('workbench.action.openSettingsJson')
      })
  } else {
    window.showInformationMessage('The portal token moved from your settings to VS Code\'s secret storage.')
  }
}

const OPEN_SETTINGS_JSON = 'Open settings.json'

export const initToken = async (context: ExtensionContext) => {
  secrets = context.secrets

  await readToken()
  await moveLegacyToken()

  context.subscriptions.push(secrets.onDidChange(async event => {
    if (event.key !== TOKEN_SECRET) return

    const previous = token

    await readToken()
    if (token !== previous) commands.executeCommand(CommandName.CHECK_FINDINGS)
  }))
}

export type SettingsSetup = Settings['base']

const isSettingsSetup = (value: unknown): value is SettingsSetup => {
  return value instanceof Object && Object.keys(value).length === 2
    && 'token' in value && typeof value.token === 'string'
    && 'url' in value && typeof value.url === 'string'
}

export const parseSettingsSetup = (value: Partial<SettingsSetup>): SettingsSetup | undefined => {
  const result: SettingsSetup = {
    token: value.token ?? '',
    url: value.url ?? '',
  }

  if (isSettingsSetup(result)) return result
}

export const saveConnection = async ({url, token}: SettingsSetup) => {
  await storeToken(token)
  await workspace.getConfiguration(SETTINGS_KEY).update('base.url', url, ConfigurationTarget.Global)
  await commands.executeCommand(CommandName.CHECK_FINDINGS)
}

export const disconnect = async () => {
  await storeToken('')
  await commands.executeCommand(CommandName.CHECK_FINDINGS)
}