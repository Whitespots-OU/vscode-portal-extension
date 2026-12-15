import {type Command, Uri, commands} from 'vscode'

import {getPortalUrl} from '@/models/Settings'
import {CommandName} from '@/package'

import {type FindingTarget, findingFacts, registerTarget, resolveTarget} from './FindingTarget'
import {isChatAvailable} from './FixWithAi'

export enum FindingActionKind {
  DETAILS = 'details',
  FIX = 'fix',
  PORTAL = 'portal',
  REJECT = 'reject',
  REJECT_FOREVER = 'rejectForever',
}

export type FindingAction = {
  kind: FindingActionKind
  title: string
  tooltip: string
  command: Command
  link: string
}

const commandAction = (kind: FindingActionKind, title: string, tooltip: string, command: CommandName, key: string): FindingAction => ({
  kind,
  title,
  tooltip,
  command: {command, title, tooltip, arguments: [key]},
  link: `command:${ command }?${ encodeURIComponent(JSON.stringify(key)) }`,
})

const portalUrl = (id: number) => `${ getPortalUrl() }/findings/${ id }`

export const findingActions = (target: FindingTarget): FindingAction[] => {
  const facts = findingFacts(target)
  const key = registerTarget(target)
  const actions: FindingAction[] = []

  if (facts.description) {
    actions.push(commandAction(FindingActionKind.DETAILS, 'Details', 'Show the full description', CommandName.SHOW_FINDING_DETAILS, key))
  }

  if (isChatAvailable()) {
    actions.push(commandAction(FindingActionKind.FIX, 'Fix with AI', 'Ask the chat agent to fix it: you review the prompt before it is sent', CommandName.FIX_WITH_AI, key))
  }

  if (facts.portalId !== null) {
    const url = portalUrl(facts.portalId)

    actions.push({...commandAction(FindingActionKind.PORTAL, 'Open in portal', url, CommandName.OPEN_IN_PORTAL, key), link: url})
  }

  if (facts.rejectable) {
    actions.push(commandAction(FindingActionKind.REJECT, 'Reject', 'Mark this finding rejected in the portal', CommandName.REJECT_FINDING, key))
  }

  if (facts.filePath) {
    actions.push(commandAction(FindingActionKind.REJECT_FOREVER, 'Always reject', `Create a portal rule that rejects findings with this name in ${ facts.filePath }`, CommandName.REJECT_FINDING_FOREVER, key))
  }

  return actions
}

const openInPortal = (argument: unknown) => {
  const target = resolveTarget(argument)
  const id = target && findingFacts(target).portalId

  if (id) commands.executeCommand('vscode.open', Uri.parse(portalUrl(id)))
}

export const registerFindingActions = () => [
  commands.registerCommand(CommandName.OPEN_IN_PORTAL, openInPortal),
]

export const findingActionLinks = (target: FindingTarget): string => {
  return findingActions(target).map(action => `[${ action.title }](${ action.link } "${ action.tooltip.replaceAll('"', '\'') }")`).join(' · ')
}

export const findingContextValue = (target: FindingTarget): string => {
  return ['finding', ...findingActions(target).map(action => action.kind)].join(' ')
}
