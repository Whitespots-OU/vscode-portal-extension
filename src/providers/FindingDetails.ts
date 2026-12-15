import {type TextDocumentContentProvider, Uri, commands, languages, workspace} from 'vscode'

import {getPortalUrl} from '@/models/Settings'
import {severityEmojiMap, severityTitleMap} from '@/models/Severity'
import {CommandName, SETTINGS_KEY} from '@/package'

import {type FindingFacts, findingFacts, registerTarget, resolveTarget} from './FindingTarget'

const SCHEME = `${ SETTINGS_KEY }-finding`

export const findingLocation = (facts: FindingFacts): string | null => {
  if (!facts.filePath) return null

  return facts.line === null ? facts.filePath : `${ facts.filePath }:${ facts.line }`
}

const renderDetails = (facts: FindingFacts): string => {
  const location = findingLocation(facts)
  const line = [
    `${ severityEmojiMap[facts.severity] } **${ severityTitleMap[facts.severity] }**`,
    facts.status,
    location ? `\`${ location }\`` : '',
    facts.portalId === null ? '' : `[Open in portal](${ getPortalUrl() }/findings/${ facts.portalId })`,
  ]

  return `# ${ facts.name }\n\n${ line.filter(Boolean).join(' · ') }\n\n---\n\n${ facts.description }\n`
}

const contentProvider: TextDocumentContentProvider = {
  provideTextDocumentContent(uri) {
    const target = resolveTarget(uri.query)

    return target ? renderDetails(findingFacts(target)) : '# This finding is gone\n\nScan again or refresh the findings to see it.\n'
  },
}

const fileName = (name: string): string => name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Finding'

export const showFindingDetails = async (argument: unknown) => {
  const target = resolveTarget(argument)

  if (!target) return

  const key = registerTarget(target)
  const document = await languages.setTextDocumentLanguage(
    await workspace.openTextDocument(Uri.from({scheme: SCHEME, path: `/${ fileName(target.finding.name) }`, query: key})),
    'markdown',
  )

  return commands.executeCommand('markdown.showPreviewToSide', document.uri)
}

export const registerFindingDetails = () => [
  workspace.registerTextDocumentContentProvider(SCHEME, contentProvider),
  commands.registerCommand(CommandName.SHOW_FINDING_DETAILS, showFindingDetails),
]
