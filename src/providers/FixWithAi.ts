import {type Disposable, commands, lm, workspace} from 'vscode'

import {severityTitleMap} from '@/models/Severity'
import {CommandName} from '@/package'

import {findingLocation} from './FindingDetails'
import {type FindingFacts, findingFacts, resolveTarget} from './FindingTarget'

const CHAT_OPEN = 'workbench.action.chat.open'
const DESCRIPTION_LIMIT = 2000

let chatAvailable = false

export const isChatAvailable = () => chatAvailable

const languageModels = lm as typeof lm | undefined

const detectChat = async () => {
  const [hasCommand, models] = await Promise.all([
    commands.getCommands(true).then(list => list.includes(CHAT_OPEN)),
    languageModels?.selectChatModels() ?? [],
  ])

  chatAvailable = hasCommand && models.length > 0
}

const shorten = (text: string): string => text.length > DESCRIPTION_LIMIT ? `${ text.slice(0, DESCRIPTION_LIMIT) }…` : text

export const fixPrompt = (facts: FindingFacts): string => {
  const location = facts.uri ? workspace.asRelativePath(facts.uri, true) + (facts.line === null ? '' : `:${ facts.line }`) : findingLocation(facts)
  const lines = [
    `Fix this security finding${ location ? ` in ${ location }` : '' }.`,
    '',
    `${ facts.name } (${ severityTitleMap[facts.severity] }${ facts.scanner ? `, reported by ${ facts.scanner }` : '' })`,
    ...facts.description ? ['', shorten(facts.description)] : [],
    '',
    'Change only what the fix needs and keep the behaviour the same. If it is a false positive, say why instead of changing the code.',
  ]

  return lines.join('\n')
}

export const fixWithAi = async (argument: unknown) => {
  const target = resolveTarget(argument)

  if (!target) return

  await commands.executeCommand(CHAT_OPEN, {query: fixPrompt(findingFacts(target)), isPartialQuery: true, mode: 'agent'})
}

export const registerFixWithAi = () => {
  detectChat()

  return [
    commands.registerCommand(CommandName.FIX_WITH_AI, fixWithAi),
    ...languageModels ? [languageModels.onDidChangeChatModels(detectChat)] : [],
  ] satisfies Disposable[]
}
