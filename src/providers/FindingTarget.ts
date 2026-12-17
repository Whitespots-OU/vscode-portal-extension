import type {Finding} from '@/models/Finding'
import type {LocalScanFinding} from '@/runner/LocalScanResults'

import {type Uri} from 'vscode'

import {OUTDATED, getFindingUri} from '@/models/Finding'
import {type Severity} from '@/models/Severity'
import {TriageStatus, triageStatusTitleMap} from '@/models/TriageStatus'
import {localFindingUri} from '@/runner/LocalScanResults'
import {verdictTitle} from '@/runner/RunnerEvents'

export type FindingTarget = {kind: 'local', finding: LocalScanFinding} | {kind: 'portal', finding: Finding}

export type FindingFacts = {
  name: string
  severity: Severity
  status: string
  scanner: string
  filePath: string | null
  line: number | null
  uri: Uri | undefined
  portalId: number | null
  rejectable: boolean
  description: string
}

export const findingFacts = (target: FindingTarget): FindingFacts => target.kind === 'local'
  ? {
    name: target.finding.name,
    severity: target.finding.severityLevel,
    status: [target.finding.blocking ? 'Blocking' : '', verdictTitle(target.finding), target.finding.outdated ? OUTDATED : ''].filter(Boolean).join(' · '),
    scanner: target.finding.scanType,
    filePath: target.finding.file_path,
    line: target.finding.line,
    uri: localFindingUri(target.finding),
    portalId: target.finding.finding_id,
    rejectable: target.finding.finding_id !== null && target.finding.triage_status !== 'rejected',
    description: target.finding.description?.trim() ?? '',
  }
  : {
    name: target.finding.name,
    severity: target.finding.severity,
    status: triageStatusTitleMap[target.finding.current_sla_level],
    scanner: target.finding.related_objects_meta?.scanner.name ?? '',
    filePath: target.finding.file_path,
    line: target.finding.line,
    uri: getFindingUri(target.finding) ?? undefined,
    portalId: target.finding.id,
    rejectable: target.finding.current_sla_level !== TriageStatus.REJECTED,
    description: target.finding.description?.trim() ?? '',
  }

const targetKey = (target: FindingTarget): string => target.kind === 'local'
  ? `local-${ target.finding.scanType }-${ target.finding.index }`
  : `portal-${ target.finding.id }`

const targetsByKey = new Map<string, FindingTarget>()

export const registerTarget = (target: FindingTarget): string => {
  const key = targetKey(target)

  targetsByKey.set(key, target)

  return key
}

export const isFindingTarget = (value: unknown): value is FindingTarget => {
  return value instanceof Object && 'kind' in value && (value.kind === 'local' || value.kind === 'portal') && 'finding' in value
}

export const resolveTarget = (argument: unknown): FindingTarget | undefined => {
  if (isFindingTarget(argument)) return argument
  if (typeof argument === 'string') return targetsByKey.get(argument)
}
