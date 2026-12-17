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

export enum LocalScanJobStatus {
  WAITING = 'waiting',
  DOWNLOADING = 'downloading',
  RUNNING = 'running',
  REPORTED = 'reported',
  CHECKING = 'checking',
  DONE = 'done',
  FAILED = 'failed',
}

export type LocalScanJob = {
  name: string
  status: LocalScanJobStatus
  seconds: number | undefined
  found: {count: number, blocking: number} | undefined
}

export type LocalScanFinding = RunnerFinding & {scanType: string, severityLevel: Severity, lineText: string | undefined, outdated: boolean}

type LocalScanState = {
  status: LocalScanStatus
  root: Uri | undefined
  step: string | undefined
  jobs: LocalScanJob[]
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
  jobs: [],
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
  update({status: LocalScanStatus.RUNNING, root, step: 'Preparing auditor-cli', jobs: [], error: undefined, blocking: 0, finishedAt: undefined, findings: []})
}

export const setLocalScanJobs = (names: string[]) => update({
  jobs: names.map(name => ({name, status: LocalScanJobStatus.WAITING, seconds: undefined, found: undefined})),
  step: undefined,
})

const updateJob = (name: string, values: (job: LocalScanJob) => Partial<LocalScanJob>) => {
  update({jobs: localScan.jobs.map(job => job.name === name ? {...job, ...values(job)} : job)})
}

export const downloadLocalScanJob = (name: string) => updateJob(name, () => ({status: LocalScanJobStatus.DOWNLOADING}))

export const startLocalScanJob = (name: string) => updateJob(name, () => ({status: LocalScanJobStatus.RUNNING}))

export const reportLocalScanJob = (name: string) => updateJob(name, () => ({status: LocalScanJobStatus.REPORTED}))

const finishedStatus = (job: LocalScanJob, succeeded: boolean): LocalScanJobStatus => {
  if (!succeeded) return LocalScanJobStatus.FAILED

  return job.status === LocalScanJobStatus.REPORTED ? LocalScanJobStatus.CHECKING : LocalScanJobStatus.DONE
}

export const finishLocalScanJob = (name: string, succeeded: boolean, seconds: number | undefined) => {
  updateJob(name, job => ({status: finishedStatus(job, succeeded), seconds}))
}

export const failLocalScanCheck = (name: string) => {
  updateJob(name, job => job.status === LocalScanJobStatus.CHECKING ? {status: LocalScanJobStatus.FAILED} : {})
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

const countBlocking = (findings: LocalScanFinding[]): number => findings.filter(finding => finding.blocking).length

export const addLocalScanFindings = async (job: string, scanType: string, list: RunnerFinding[]) => {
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

  update({blocking: countBlocking(localScan.findings)})
  updateJob(job, () => ({status: LocalScanJobStatus.DONE, found: {count: findings.length, blocking: countBlocking(findings)}}))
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
  update({status, step: undefined, error, finishedAt: new Date()})
}

const SETTLED_STATUSES = [LocalScanJobStatus.DONE, LocalScanJobStatus.FAILED]
const ACTIVE_STATUSES = [LocalScanJobStatus.DOWNLOADING, LocalScanJobStatus.RUNNING, LocalScanJobStatus.REPORTED]

export const settledJobs = (): number => localScan.jobs.filter(job => SETTLED_STATUSES.includes(job.status)).length

export const localScanProgress = (): string => {
  return localScan.jobs.length ? `${ settledJobs() } of ${ localScan.jobs.length } jobs done` : ''
}

export const localScanActivity = (): string => {
  const [first, ...others] = localScan.jobs.filter(job => ACTIVE_STATUSES.includes(job.status))

  if (first) return others.length ? `${ first.name } and ${ others.length } more` : first.name
  if (localScan.jobs.some(job => job.status === LocalScanJobStatus.CHECKING)) return 'Checking results with the portal'

  return localScan.step ?? ''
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

  update({findings, blocking: countBlocking(findings)})
}

export const compareLocalFindings = (a: LocalScanFinding, b: LocalScanFinding): number => {
  return Number(b.blocking) - Number(a.blocking) || b.severityLevel - a.severityLevel || (a.line ?? 0) - (b.line ?? 0)
}

export const countLabel = (count: number, blocking: number): string => {
  if (!blocking) return String(count)
  if (blocking === count) return `${ blocking } blocking`

  return `${ count }, ${ blocking } blocking`
}
