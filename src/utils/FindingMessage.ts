import type {Finding} from '@/models/Finding'
import type {LocalScanFinding} from '@/runner/LocalScanResults'

import {MarkdownString} from 'vscode'

import {OUTDATED} from '@/models/Finding'
import {type Severity, severityEmojiMap, severityTitleMap} from '@/models/Severity'
import {triageStatusTitleMap} from '@/models/TriageStatus'
import {findingActionLinks} from '@/providers/FindingActions'
import {verdictTitle} from '@/runner/RunnerEvents'

const severityLabel = (severity: Severity) => `${ severityEmojiMap[severity] } **${ severityTitleMap[severity] }**`

const hover = (lines: string[]): MarkdownString => {
  const message = new MarkdownString(lines.filter(Boolean).join('\n\n'))

  message.isTrusted = true

  return message
}

export const getFindingHoverMessage = (value: Finding, outdated: boolean, prefix: string = '') => {
  const facts = [
    severityLabel(value.severity),
    triageStatusTitleMap[value.current_sla_level],
    outdated ? OUTDATED : '',
  ]

  return hover([
    `${ prefix }**${ value.name }**`,
    facts.filter(Boolean).join(' · '),
    findingActionLinks({kind: 'portal', finding: value}),
  ])
}

export const getLocalFindingHoverMessage = (value: LocalScanFinding, {prefix = '', named = false}: {prefix?: string, named?: boolean} = {}) => {
  const facts = [
    severityLabel(value.severityLevel),
    value.blocking ? '**Blocking**' : '',
    verdictTitle(value),
    value.outdated ? OUTDATED : '',
  ]

  return hover([
    named ? `**${ value.name }**` : '',
    `${ prefix }${ facts.filter(Boolean).join(' · ') }`,
    findingActionLinks({kind: 'local', finding: value}),
  ])
}
