import {EventEmitter, type TextDocument, type TextDocumentChangeEvent, Uri, workspace} from 'vscode'

import {Severity} from '@/models/Severity'

import {type LineEdit, moveLineThrough, toLineEdit} from './LineTracking'
import {type RunnerFinding, isFindingShown} from './RunnerEvents'

export enum LocalScanStatus {
  IDLE = 'idle',
  RUNNING = 'running',
  DONE = 'done',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
}

export type LocalScanFinding = RunnerFinding & {scanType: string, severityLevel: Severity, lineText: string | undefined, outdated: boolean}

type LocalScanState = {
  status: LocalScanStatus
  root: Uri | undefined
  step: string | undefined
  jobs: number
  finished: number
  running: string[]
  error: string | undefined
  blocking: number
  finishedAt: Date | undefined
  findings: LocalScanFinding[]
}

const severityLevelMap: Record<string, Severity> = {
  critical: Severity.CRITICAL,
  high: Severity.HIGH,
  medium: Severity.MEDIUM,
  low: Severity.LOW,
  info: Severity.INFO,
}

const changed = new EventEmitter<void>()

export const onDidChangeLocalScan = changed.event

export const localScan: LocalScanState = {
  status: LocalScanStatus.IDLE,
  root: undefined,
  step: undefined,
  jobs: 0,
  finished: 0,
  running: [],
  error: undefined,
  blocking: 0,
  finishedAt: undefined,
  findings: [],
}

const editsWhileScanning = new Map<string, LineEdit[]>()

const update = (values: Partial<LocalScanState>) => {
  Object.assign(localScan, values)
  changed.fire()
}

export const startLocalScan = (root: Uri) => {
  editsWhileScanning.clear()
  update({status: LocalScanStatus.RUNNING, root, step: 'Preparing auditor-cli', jobs: 0, finished: 0, running: [], error: undefined, blocking: 0, finishedAt: undefined, findings: []})
}

export const setLocalScanStep = (step: string) => update({step})

export const setLocalScanJobs = (jobs: number) => update({jobs, step: undefined})

export const startLocalScanJob = (job: string) => update({running: [...localScan.running, job]})

export const finishLocalScanJob = (job: string) => {
  update({running: localScan.running.filter(item => item !== job), finished: localScan.finished + 1})
}

const readLine = (document: TextDocument, line: number): string | undefined => {
  return line < document.lineCount ? document.lineAt(line).text.trim() : undefined
}

const openDocuments = async (findings: LocalScanFinding[]): Promise<Map<string, TextDocument>> => {
  const uris = new Set(findings.flatMap(finding => finding.line === null ? [] : localFindingUri(finding)?.toString() ?? []))
  const documents = await Promise.all([...uris].map(uri => workspace.openTextDocument(Uri.parse(uri)).then(document => [[uri, document] as const], () => [])))

  return new Map(documents.flat())
}

const startTracking = (finding: LocalScanFinding, document: TextDocument | undefined) => {
  if (!document || finding.line === null) return

  const {line, edited} = moveLineThrough(finding.line - 1, editsWhileScanning.get(document.uri.toString()) ?? [])

  finding.line = line + 1
  finding.lineText = edited ? undefined : readLine(document, line)
  finding.outdated = finding.lineText === undefined
}

export const addLocalScanFindings = async (scanType: string, list: RunnerFinding[]) => {
  const findings = list.filter(isFindingShown).map<LocalScanFinding>(finding => ({
    ...finding,
    scanType,
    severityLevel: severityLevelMap[finding.severity.toLowerCase()] ?? Severity.INFO,
    lineText: undefined,
    outdated: false,
  }))
  const documents = await openDocuments(findings)

  findings.forEach(finding => startTracking(finding, documents.get(localFindingUri(finding)?.toString() ?? '')))

  localScan.findings.push(...findings)

  update({blocking: localScan.findings.filter(finding => finding.blocking).length})
}

const trackEdits = (finding: LocalScanFinding, document: TextDocument, edits: LineEdit[]): boolean => {
  if (finding.line === null) return false

  const before = finding.line - 1
  const restored = finding.outdated && finding.lineText !== undefined && readLine(document, before) === finding.lineText
  const {line, edited} = restored ? {line: before, edited: false} : moveLineThrough(before, edits)
  const outdated = finding.lineText === undefined ? finding.outdated || edited : readLine(document, line) !== finding.lineText

  if (line === before && outdated === finding.outdated) return false

  Object.assign(finding, {line: line + 1, outdated})

  return true
}

export const trackLocalFindings = ({document, contentChanges}: TextDocumentChangeEvent) => {
  if (!contentChanges.length) return

  const uri = document.uri.toString()
  const edits = contentChanges.map(toLineEdit)

  if (localScan.status === LocalScanStatus.RUNNING) editsWhileScanning.set(uri, [...editsWhileScanning.get(uri) ?? [], ...edits])

  const moved = localFindingsInFile(document.uri).filter(finding => trackEdits(finding, document, edits))

  if (moved.length) changed.fire()
}

export const outdatedLocalFindings = (): number => localScan.findings.filter(finding => finding.outdated).length

export const finishLocalScan = (status: LocalScanStatus.DONE | LocalScanStatus.CANCELLED | LocalScanStatus.FAILED, error?: string) => {
  update({status, step: undefined, running: [], error, finishedAt: new Date()})
}

export const localScanProgress = (): string => {
  if (!localScan.jobs) return ''

  return `${ localScan.finished } of ${ localScan.jobs } jobs done`
}

export const localScanActivity = (): string => {
  const [first, ...others] = localScan.running

  if (!first) return localScan.step ?? ''

  return others.length ? `${ first } and ${ others.length } more` : first
}

export const localScanTime = (): string => {
  return localScan.finishedAt?.toLocaleTimeString(undefined, {hour: '2-digit', minute: '2-digit'}) ?? ''
}

export const localFindingIds = (): Set<number> => {
  return new Set(localScan.findings.flatMap(finding => finding.finding_id === null ? [] : [finding.finding_id]))
}

export const localFindingUri = (finding: LocalScanFinding): Uri | undefined => {
  const path = finding.local_path ?? finding.file_path

  return localScan.root && path ? Uri.joinPath(localScan.root, path) : undefined
}

export const localFindingsInFile = (uri: Uri): LocalScanFinding[] => {
  return localScan.findings.filter(finding => localFindingUri(finding)?.toString() === uri.toString())
}

export const removeLocalFindings = (predicate: (finding: LocalScanFinding) => boolean) => {
  const findings = localScan.findings.filter(finding => !predicate(finding))

  if (findings.length === localScan.findings.length) return

  update({findings, blocking: findings.filter(finding => finding.blocking).length})
}

export const compareLocalFindings = (a: LocalScanFinding, b: LocalScanFinding): number => {
  return Number(b.blocking) - Number(a.blocking) || b.severityLevel - a.severityLevel || (a.line ?? 0) - (b.line ?? 0)
}

export const countLabel = (count: number, blocking: number): string => {
  if (!blocking) return String(count)
  if (blocking === count) return `${ blocking } blocking`

  return `${ count }, ${ blocking } blocking`
}
