import {ProgressLocation, window} from 'vscode'

import {type ConnectionCheck, checkConnection} from '@/api/modules/ProfileApi'
import {type SettingsSetup, getPortalUrl, getSettings, saveConnection} from '@/models/Settings'

const connectedMessage = (url: string, username: string) => `Connected to ${ url }${ username ? ` as ${ username }` : '' }`

export const setupSettings = async (value: SettingsSetup) => {
  await saveConnection(value)

  const check = await checkConnection(value.url, value.token)

  if (check.status === 'ok') window.showInformationMessage(connectedMessage(getPortalUrl(), check.username))
}

const validUrl = (value: string) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol) ? undefined : 'Start the URL with https:// or http://'
  } catch {
    return 'Enter the portal URL, for example https://portal.example.com'
  }
}

const TOKEN_PROMPT = 'API token from your profile in the portal. VS Code keeps it in its secret storage.'
const SAVE_ANYWAY = 'Save Anyway'
const CHANGE_URL = 'Change URL'

const askUrl = (value: string) => window.showInputBox({
  title: 'Connect to your Security Portal (1/2)',
  prompt: 'External URL of your portal',
  placeHolder: 'https://portal.example.com',
  value,
  ignoreFocusOut: true,
  validateInput: value => validUrl(value.trim()),
})

const askToken = (prompt: string) => window.showInputBox({
  title: 'Connect to your Security Portal (2/2)',
  prompt,
  password: true,
  ignoreFocusOut: true,
  validateInput: value => value.trim() ? undefined : 'Paste the API token',
})

const checkWithProgress = (url: string, token: string): Thenable<ConnectionCheck> => {
  return window.withProgress({location: ProgressLocation.Notification, title: `Checking the token with ${ url }`}, () => checkConnection(url, token))
}

export const connect = async () => {
  let url = getSettings().base.url

  for (;;) {
    const enteredUrl = await askUrl(url)

    if (enteredUrl === undefined) return

    url = enteredUrl.trim()

    let prompt = TOKEN_PROMPT

    for (;;) {
      const enteredToken = await askToken(prompt)

      if (enteredToken === undefined) return

      const token = enteredToken.trim()
      const check = await checkWithProgress(url, token)

      if (check.status === 'rejected') {
        prompt = `${ url } did not accept this token. Paste a token from your profile in the portal.`
        continue
      }

      if (check.status === 'ok') {
        await saveConnection({url, token})
        window.showInformationMessage(connectedMessage(getPortalUrl(), check.username))
        return
      }

      const choice = await window.showWarningMessage(`Could not reach ${ url }`, {modal: true, detail: check.message}, SAVE_ANYWAY, CHANGE_URL)

      if (choice === SAVE_ANYWAY) await saveConnection({url, token})
      if (choice !== CHANGE_URL) return

      break
    }
  }
}
