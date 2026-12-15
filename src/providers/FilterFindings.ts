import {ConfigurationTarget, type QuickPickItem, QuickPickItemKind, commands, window, workspace} from 'vscode'

import {type Settings, getSettings} from '@/models/Settings'
import {severityList, severityTitleEmojiMap} from '@/models/Severity'
import {triageStatusList, triageStatusTitleMap} from '@/models/TriageStatus'
import {CommandName, SETTINGS_KEY} from '@/package'

type FilterKey = keyof Settings['filter'] & ('severity' | 'triageStatuses')

type FilterItem = QuickPickItem & {key: FilterKey, value: string}

const severityTitles: string[] = severityList.map(item => severityTitleEmojiMap[item])
const statusTitles: string[] = triageStatusList.map(item => triageStatusTitleMap[item])

const separator = (label: string) => ({label, kind: QuickPickItemKind.Separator}) as FilterItem

const filterItems = (): FilterItem[] => {
  const {severity, triageStatuses} = getSettings().filter

  return [
    separator('Severity'),
    ...severityTitles.map(value => ({label: value, key: 'severity', value, picked: (severity as string[]).includes(value)}) as FilterItem),
    separator('Triage status'),
    ...statusTitles.map(value => ({label: value, key: 'triageStatuses', value, picked: (triageStatuses as string[]).includes(value)}) as FilterItem),
  ]
}

const settingTarget = (key: FilterKey): ConfigurationTarget => {
  const inspected = workspace.getConfiguration(SETTINGS_KEY).inspect(`filter.${ key }`)

  return inspected?.workspaceValue === undefined ? ConfigurationTarget.Global : ConfigurationTarget.Workspace
}

const defaultValue = (key: FilterKey): string[] => workspace.getConfiguration(SETTINGS_KEY).inspect<string[]>(`filter.${ key }`)?.defaultValue ?? []

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every(item => b.includes(item))

export const updateFilteredContext = () => {
  const {severity, triageStatuses} = getSettings().filter
  const filtered = !sameSet(severity, defaultValue('severity')) || !sameSet(triageStatuses, defaultValue('triageStatuses'))

  commands.executeCommand('setContext', 'portal.filtered', filtered)
}

export const filterFindings = async () => {
  const picked = await window.showQuickPick(filterItems(), {
    title: 'Filter portal findings',
    placeHolder: 'Show portal findings with these severities and triage statuses',
    canPickMany: true,
  })

  if (!picked) return

  const values = (key: FilterKey) => picked.filter(item => item.key === key).map(item => item.value)

  if (!values('severity').length || !values('triageStatuses').length) {
    window.showWarningMessage('Pick at least one severity and one triage status.')
    return
  }

  for (const key of ['severity', 'triageStatuses'] as const) {
    await workspace.getConfiguration(SETTINGS_KEY).update(`filter.${ key }`, values(key), settingTarget(key))
  }
}

export const registerFilterFindings = () => {
  updateFilteredContext()

  return [
    commands.registerCommand(CommandName.FILTER_FINDINGS, filterFindings),
    workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration(`${ SETTINGS_KEY }.filter`)) updateFilteredContext()
    }),
  ]
}
