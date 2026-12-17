import {type Command, type Event, EventEmitter, Range, ThemeColor, ThemeIcon, type TreeDataProvider, TreeItem, TreeItemCollapsibleState, Uri, commands, window, workspace} from 'vscode'

import WorkspaceState from '@/utils/WorkspaceState'

import {type Finding, getFindingUri} from '@/models/Finding'
import {isConfigured} from '@/models/Settings'
import {Severity, severityEmojiMap, severityList, severityTitleMap} from '@/models/Severity'
import {triageStatusTitleMap} from '@/models/TriageStatus'
import {CommandName, ViewName} from '@/package'
import {
  type LocalScanFinding,
  type LocalScanJob,
  LocalScanJobStatus,
  LocalScanStatus,
  compareLocalFindings,
  countLabel,
  localFindingIds,
  localFindingUri,
  localScan,
  localScanActivity,
  localScanProgress,
  localScanTime,
  onDidChangeLocalScan,
  outdatedLocalFindings,
} from '@/runner/LocalScanResults'
import {verdictTitle} from '@/runner/RunnerEvents'
import {context} from '@/utils/Context'
import {getFindingHoverMessage, getLocalFindingHoverMessage} from '@/utils/FindingMessage'
import {PortalStatus, onDidChangePortalStatus, portal} from '@/utils/PortalStatus'

import {findingContextValue} from './FindingActions'

enum Section {
  LOCAL = 'local',
  PORTAL = 'portal',
}

export enum GroupBy {
  FILE = 'file',
  SEVERITY = 'severity',
}

type Notice = {
  label: string
  icon: ThemeIcon
  description?: string
  tooltip?: string
  command?: Command
}

type Node =
  | {kind: 'section', section: Section}
  | {kind: 'file', section: Section.LOCAL, uri: string, findings: LocalScanFinding[]}
  | {kind: 'file', section: Section.PORTAL, uri: string, findings: Finding[]}
  | {kind: 'severity', section: Section.LOCAL, severity: Severity, findings: LocalScanFinding[]}
  | {kind: 'severity', section: Section.PORTAL, severity: Severity, findings: Finding[]}
  | {kind: 'local', finding: LocalScanFinding}
  | {kind: 'portal', finding: Finding}
  | {kind: 'progress'}
  | {kind: 'job', job: LocalScanJob}
  | {kind: 'notice', notice: Notice}

const SHOW_LOG: Command = {command: CommandName.SHOW_RUNNER_LOG, title: 'Show local scan log'}
const SCAN: Command = {command: CommandName.SCAN_CHANGES, title: 'Scan changes locally'}
const REFRESH: Command = {command: CommandName.CHECK_FINDINGS, title: 'Refresh findings'}

const passIcon = () => new ThemeIcon('pass', new ThemeColor('testing.iconPassed'))
const errorIcon = () => new ThemeIcon('error', new ThemeColor('list.errorForeground'))

const openAt = (uri: Uri, line: number | null): Command => ({
  command: 'vscode.open',
  title: 'Open file',
  arguments: [uri, ...(line === null ? [] : [{selection: new Range(line - 1, 0, line - 1, 0)}])],
})

const getCommandFindingOpen = (value: Finding): Command | undefined => {
  const uri = getFindingUri(value)

  return uri === null ? undefined : openAt(uri, value.line)
}

const getCommandLocalFindingOpen = (value: LocalScanFinding): Command | undefined => {
  const uri = localFindingUri(value)

  return uri && openAt(uri, value.line)
}

const groupByKey = <T>(list: T[], key: (item: T) => string | undefined): Record<string, T[]> => {
  return list.reduce<Record<string, T[]>>((result, current) => {
    const value = key(current)

    if (value !== undefined) (result[value] ??= []).push(current)

    return result
  }, {})
}

const groupBySeverity = <T>(list: T[], severity: (item: T) => Severity): [Severity, T[]][] => {
  return severityList.map(level => [level, list.filter(item => severity(item) === level)] as [Severity, T[]]).filter(([, items]) => items.length)
}

const relativePath = (uri: string): string => workspace.asRelativePath(Uri.parse(uri), (workspace.workspaceFolders?.length ?? 0) > 1)

const sortedUris = (group: Record<string, unknown[]>): string[] => {
  return Object.keys(group).map(uri => [uri, relativePath(uri)]).sort((a, b) => a[1] > b[1] ? 1 : a[1] < b[1] ? -1 : 0).map(([uri]) => uri)
}

const severityLabel = (severity: Severity): string => `${ severityEmojiMap[severity] } ${ severityTitleMap[severity] }`

const GROUP_BY_KEY = 'groupBy'

export let groupBy = GroupBy.FILE

const findingDescription = (uri: Uri | undefined | null, line: number | null, severity: Severity, ...details: string[]): string => {
  if (groupBy === GroupBy.SEVERITY) {
    const place = uri ? relativePath(uri.toString()) + (line === null ? '' : `:${ line }`) : ''

    return [place, ...details].filter(Boolean).join(' · ')
  }

  return [...(line === null ? [] : [`line ${ line }`]), severityLabel(severity), ...details].join(' · ')
}

const comparePortalFindings = (a: Finding, b: Finding): number => b.severity - a.severity || (a.line ?? 0) - (b.line ?? 0)

const localFindingIcon = (finding: LocalScanFinding): ThemeIcon => {
  if (finding.blocking) return errorIcon()
  if (finding.verdict === 'known') return new ThemeIcon('info')

  return new ThemeIcon('warning', new ThemeColor('list.warningForeground'))
}

const localSectionDescription = (): string => {
  const count = localScan.findings.length
  const found = count ? countLabel(count, localScan.blocking) : ''

  switch (localScan.status) {
    case LocalScanStatus.IDLE:
      return 'not scanned yet'
    case LocalScanStatus.RUNNING:
      return found ? `scanning · ${ found }` : 'scanning'
    case LocalScanStatus.CANCELLED:
      return 'scan cancelled'
    case LocalScanStatus.FAILED:
      return found ? `scan failed · ${ found }` : 'scan failed'
    case LocalScanStatus.DONE:
      return `${ found || 'no findings' } · ${ localScanTime() }`
  }
}

const localNotices = (): Notice[] => {
  switch (localScan.status) {
    case LocalScanStatus.IDLE:
      return [{label: 'Scan your changes', icon: new ThemeIcon('play'), tooltip: 'Run auditor-cli on your uncommitted changes and check what it finds against the portal', command: SCAN}]
    case LocalScanStatus.RUNNING:
      return []
    case LocalScanStatus.CANCELLED:
      return [{label: 'Scan cancelled', icon: new ThemeIcon('circle-slash'), description: 'scan again', command: SCAN}]
    case LocalScanStatus.FAILED:
      return [
        {label: 'Scan failed', icon: errorIcon(), description: localScan.error, tooltip: localScan.error, command: SHOW_LOG},
        {label: 'Scan again', icon: new ThemeIcon('play'), command: SCAN},
      ]
    case LocalScanStatus.DONE:
      if (!localScan.findings.length) return [{label: 'No findings in your changes', icon: passIcon()}]

      return outdatedLocalFindings() ? [{label: 'Scan again to check your edits', icon: new ThemeIcon('play'), command: SCAN}] : []
  }
}

const jobIcon = (job: LocalScanJob): ThemeIcon => {
  switch (job.status) {
    case LocalScanJobStatus.WAITING:
      return new ThemeIcon('circle-outline')
    case LocalScanJobStatus.DOWNLOADING:
      return new ThemeIcon('cloud-download')
    case LocalScanJobStatus.RUNNING:
    case LocalScanJobStatus.REPORTED:
    case LocalScanJobStatus.CHECKING:
      return new ThemeIcon('sync~spin')
    case LocalScanJobStatus.FAILED:
      return new ThemeIcon('warning', new ThemeColor('list.warningForeground'))
    case LocalScanJobStatus.DONE:
      return job.found?.blocking ? errorIcon() : passIcon()
  }
}

const jobDescription = (job: LocalScanJob): string => {
  switch (job.status) {
    case LocalScanJobStatus.WAITING:
      return 'waiting'
    case LocalScanJobStatus.DOWNLOADING:
      return 'downloading'
    case LocalScanJobStatus.RUNNING:
    case LocalScanJobStatus.REPORTED:
      return 'running'
    case LocalScanJobStatus.CHECKING:
      return 'checking'
    case LocalScanJobStatus.FAILED:
      return 'failed'
    case LocalScanJobStatus.DONE:
      if (job.found) return job.found.count ? countLabel(job.found.count, job.found.blocking) : 'no findings'

      return 'done'
  }
}

const portalNotice = (count: number): Notice | undefined => {
  switch (portal.status) {
    case PortalStatus.LOADING:
      return count ? undefined : {label: 'Loading findings', icon: new ThemeIcon('loading~spin')}
    case PortalStatus.NO_REPOSITORY:
      return {label: portal.message ?? 'No git repository', icon: new ThemeIcon('info')}
    case PortalStatus.NOT_FOUND:
      return {label: (workspace.workspaceFolders?.length ?? 0) > 1 ? 'These folders are not in the portal' : 'This repository is not in the portal', icon: new ThemeIcon('info'), tooltip: portal.message}
    case PortalStatus.FAILED:
      return {label: 'Could not load findings', icon: errorIcon(), description: portal.message, tooltip: portal.message, command: REFRESH}
    case PortalStatus.LOADED:
      if (portal.message) return {label: portal.message, icon: new ThemeIcon('info')}

      return count ? undefined : {label: 'No open findings for this repository', icon: passIcon()}
  }
}

const portalSectionDescription = (count: number): string => {
  switch (portal.status) {
    case PortalStatus.LOADING:
      return 'loading'
    case PortalStatus.LOADED:
      if (!count) return ''

      return WorkspaceState.findingsCount > count ? `${ count } of ${ WorkspaceState.findingsCount }` : String(count)
    default:
      return ''
  }
}

const describe = (item: TreeItem): TreeItem => {
  const label = typeof item.label === 'string' ? item.label : item.label?.label

  item.accessibilityInformation ??= {label: [label, item.description].filter(Boolean).join(', ')}

  return item
}

const blockingCount = (node: Extract<Node, {findings: unknown}>): number => {
  return node.section === Section.LOCAL ? node.findings.filter(finding => finding.blocking).length : 0
}

const toggledElements = new Set<string>()

const nodeId = (node: Node): string | undefined => {
  if (node.kind === 'section') return node.section
  if (node.kind === 'progress') return node.kind
  if (node.kind === 'file') return `${ node.section }:${ node.uri }`
  if (node.kind === 'severity') return `${ node.section }:severity:${ node.severity }`
}

const expandedByDefault = (node: Node) => {
  if (node.kind === 'section' || node.kind === 'progress') return true
  if (node.kind === 'severity') return node.section === Section.LOCAL || node.severity >= Severity.HIGH

  return node.kind === 'file' && node.section === Section.LOCAL
}

const collapsible = (node: Node): TreeItemCollapsibleState => {
  return expandedByDefault(node) !== toggledElements.has(nodeId(node) ?? '') ? TreeItemCollapsibleState.Expanded : TreeItemCollapsibleState.Collapsed
}

const setExpanded = (node: Node, expanded: boolean) => {
  const id = nodeId(node)

  if (!id) return
  if (expanded === expandedByDefault(node)) toggledElements.delete(id)
  else toggledElements.add(id)
}

class TreeDataProviderFinding implements TreeDataProvider<Node> {
  private _onDidChangeTreeData: EventEmitter<Node | undefined | void> = new EventEmitter<Node | undefined | void>()
  readonly onDidChangeTreeData: Event<Node | undefined | void> = this._onDidChangeTreeData.event

  public groupList: Record<string, Finding[]> = {}

  constructor() {
    onDidChangeLocalScan(() => this.refresh())
    onDidChangePortalStatus(() => this.refresh())
  }

  public updateList() {
    this.groupList = groupByKey(WorkspaceState.findingList, item => getFindingUri(item)?.toString())

    this.updateHeader()
  }

  public updateHeader() {
    this._onDidChangeTreeData.fire()
  }

  private refresh() {
    viewFindings.badge = localScan.blocking ? {value: localScan.blocking, tooltip: `${ localScan.blocking } blocking in your changes`} : undefined

    this._onDidChangeTreeData.fire()
  }

  private portalCount(): number {
    return Object.values(this.groupList).reduce((result, current) => result + current.length, 0)
  }

  getTreeItem(node: Node): TreeItem {
    return describe(this.createTreeItem(node))
  }

  private createTreeItem(node: Node): TreeItem {
    switch (node.kind) {
      case 'section': {
        const local = node.section === Section.LOCAL
        const item = new TreeItem(local ? 'Your changes' : 'Portal findings', collapsible(node))

        item.id = node.section
        item.iconPath = new ThemeIcon(local ? 'git-commit' : 'cloud')
        item.description = local ? localSectionDescription() : portalSectionDescription(this.portalCount())
        item.tooltip = local ? 'What auditor-cli finds in your uncommitted changes, checked against the portal' : 'Findings the portal has for this repository'

        return item
      }
      case 'file': {
        const item = new TreeItem(relativePath(node.uri), collapsible(node))

        item.id = nodeId(node)
        item.description = countLabel(node.findings.length, blockingCount(node))
        item.resourceUri = Uri.parse(node.uri)
        item.iconPath = ThemeIcon.File

        return item
      }
      case 'severity': {
        const item = new TreeItem(severityLabel(node.severity), collapsible(node))

        item.id = nodeId(node)
        item.description = countLabel(node.findings.length, blockingCount(node))

        return item
      }
      case 'local': {
        const {finding} = node
        const item = new TreeItem(finding.name)

        item.iconPath = localFindingIcon(finding)
        item.description = findingDescription(localFindingUri(finding), finding.line, finding.severityLevel, verdictTitle(finding), ...finding.outdated ? ['line changed'] : [])
        item.tooltip = getLocalFindingHoverMessage(finding, {named: true})
        item.command = getCommandLocalFindingOpen(finding)
        item.contextValue = findingContextValue(node)
        item.accessibilityInformation = {label: [finding.name, ...finding.blocking ? ['blocking'] : [], item.description].join(', ')}

        return item
      }
      case 'portal': {
        const {finding} = node
        const item = new TreeItem(finding.name)

        item.description = findingDescription(getFindingUri(finding), finding.line, finding.severity, triageStatusTitleMap[finding.current_sla_level], ...(localFindingIds().has(finding.id) ? ['in your changes'] : []))
        item.tooltip = getFindingHoverMessage(finding, false)
        item.command = getCommandFindingOpen(finding)
        item.contextValue = findingContextValue(node)

        return item
      }
      case 'progress': {
        const item = new TreeItem(['Scanning', localScanProgress()].filter(Boolean).join(' · '), localScan.jobs.length ? collapsible(node) : TreeItemCollapsibleState.None)

        item.id = localScan.jobs.length ? nodeId(node) : undefined
        item.iconPath = new ThemeIcon('sync~spin')
        item.description = localScan.jobs.length ? '' : localScanActivity()
        item.tooltip = 'Show the auditor-cli log'
        item.command = SHOW_LOG

        return item
      }
      case 'job': {
        const {job} = node
        const item = new TreeItem(job.name)

        item.iconPath = jobIcon(job)
        item.description = jobDescription(job)
        item.tooltip = job.seconds === undefined ? undefined : `Took ${ Math.round(job.seconds) }s. Show the auditor-cli log`
        item.command = SHOW_LOG

        return item
      }
      case 'notice': {
        const {notice} = node
        const item = new TreeItem(notice.label)

        item.iconPath = notice.icon
        item.description = notice.description
        item.tooltip = notice.tooltip
        item.command = notice.command

        return item
      }
    }
  }

  getChildren(node?: Node): Node[] {
    if (!node) return isConfigured() ? [{kind: 'section', section: Section.LOCAL}, {kind: 'section', section: Section.PORTAL}] : []

    switch (node.kind) {
      case 'section':
        return node.section === Section.LOCAL ? this.localChildren() : this.portalChildren()
      case 'file':
      case 'severity':
        return node.section === Section.LOCAL
          ? [...node.findings].sort(compareLocalFindings).map(finding => ({kind: 'local', finding}))
          : [...node.findings].sort(comparePortalFindings).map(finding => ({kind: 'portal', finding}))
      case 'progress':
        return localScan.jobs.map(job => ({kind: 'job', job}))
      default:
        return []
    }
  }

  private localGroups(): Node[] {
    if (groupBy === GroupBy.SEVERITY) {
      return groupBySeverity(localScan.findings, finding => finding.severityLevel).map(([severity, findings]) => ({kind: 'severity', section: Section.LOCAL, severity, findings}))
    }

    const group = groupByKey(localScan.findings, finding => localFindingUri(finding)?.toString())

    return sortedUris(group).map(uri => ({kind: 'file', section: Section.LOCAL, uri, findings: group[uri]}))
  }

  private portalGroups(): Node[] {
    if (groupBy === GroupBy.SEVERITY) {
      return groupBySeverity(Object.values(this.groupList).flat(), finding => finding.severity).map(([severity, findings]) => ({kind: 'severity', section: Section.PORTAL, severity, findings}))
    }

    return sortedUris(this.groupList).map(uri => ({kind: 'file', section: Section.PORTAL, uri, findings: this.groupList[uri]}))
  }

  private localChildren(): Node[] {
    const progress = localScan.status === LocalScanStatus.RUNNING ? [{kind: 'progress'} as const] : []

    return [...progress, ...localNotices().map(notice => ({kind: 'notice', notice}) as const), ...this.localGroups()]
  }

  private portalChildren(): Node[] {
    const notice = portalNotice(this.portalCount())

    return [...notice ? [{kind: 'notice', notice} as const] : [], ...this.portalGroups()]
  }
}

export const treeDataProviderFinding = new TreeDataProviderFinding()

const viewFindings = window.createTreeView(ViewName.FINDINGS, {
  treeDataProvider: treeDataProviderFinding,
})

viewFindings.onDidExpandElement(e => setExpanded(e.element, true))

viewFindings.onDidCollapseElement(e => setExpanded(e.element, false))

export const portalFindingsInFile = (uri: Uri): Finding[] => treeDataProviderFinding.groupList[uri.toString()] ?? []

export const setGroupBy = (value: GroupBy) => {
  groupBy = value
  context.globalState.update(GROUP_BY_KEY, value)
  commands.executeCommand('setContext', 'portal.groupBy', value)
  treeDataProviderFinding.updateHeader()
}

export const restoreGroupBy = () => setGroupBy(context.globalState.get<GroupBy>(GROUP_BY_KEY) ?? GroupBy.FILE)
