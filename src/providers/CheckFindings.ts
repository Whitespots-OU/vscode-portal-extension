import {type WorkspaceFolder, commands, window, workspace} from 'vscode'

import {ApiError} from 'eco-vue-js/dist/utils/api'

import WorkspaceState from '@/utils/WorkspaceState'

import AssetApi from '@/api/modules/AssetApi'
import FindingApi from '@/api/modules/FindingApi'
import {type Asset, AssetType, parseGitUrl} from '@/models/Asset'
import {type Finding, getFindingUri} from '@/models/Finding'
import {getPortalUrl, getSettings, isConfigured} from '@/models/Settings'
import {severityTitleEmojiMapReverse} from '@/models/Severity'
import {triageStatusTitleMapReverse} from '@/models/TriageStatus'
import {CommandName, ViewName} from '@/package'
import {getGitRemoteUrl} from '@/utils/GitConfig'
import {outputChannel} from '@/utils/OutputChannel'
import {PortalStatus, setPortalStatus} from '@/utils/PortalStatus'

import {applyDecorationsFinding} from './DecorationsFinding'
import {treeDataProviderFinding} from './TreeDataProviderFinding'

const OPEN_SETTINGS = 'Open Settings'
const CONNECT = 'Connect'
const SHOW_LOG = 'Show Log'
const AUTH_FAILED = [401, 403]

type FolderLookup =
  | {folder: WorkspaceFolder, assets: Asset[]}
  | {folder: WorkspaceFolder, status: PortalStatus.NO_REPOSITORY | PortalStatus.NOT_FOUND, message: string}

const lookUpFolder = async (folder: WorkspaceFolder): Promise<FolderLookup> => {
  const repositoryUrl = await getGitRemoteUrl(folder.uri.fsPath)

  if (!repositoryUrl) return {folder, status: PortalStatus.NO_REPOSITORY, message: `${ folder.name } has no git remote to look up in the portal`}

  outputChannel.appendLine(`Found repository URL for ${ folder.name }: ${ repositoryUrl }`)

  const parsed = parseGitUrl(repositoryUrl)

  if (!parsed) return {folder, status: PortalStatus.NO_REPOSITORY, message: `The git remote ${ repositoryUrl } is not a repository URL the portal knows`}

  const response = await AssetApi.getList({asset_type: AssetType.REPOSITORY, search: `${ parsed.domain } ${ parsed.path }`})

  const assets = response.data.results.filter(item => {
    const domainIndex = item.value.indexOf(parsed.domain)
    const pathIndex = item.value.indexOf(parsed.path)

    if (domainIndex === -1 || pathIndex === -1) return false

    return item.value.substring(domainIndex + parsed.domain.length, pathIndex).length <= 1
  })

  if (!assets.length) return {folder, status: PortalStatus.NOT_FOUND, message: `${ parsed.path } is not an asset in the portal`}

  assets.forEach(item => {
    outputChannel.appendLine(item.value + (item.related_objects_meta?.product.name ? ` ( ${ item.related_objects_meta.product.name } | ${ item.related_objects_meta.product.related_objects_meta.product_type.name } )`: ''))
  })

  return {folder, assets}
}

const readLine = async (finding: Finding) => {
  if (finding.line === null) {
    finding.line_text = '[Line is not provided]'
    return
  }

  const uri = getFindingUri(finding)

  if (!uri) {
    finding.line_text = '[File path is not provided]'
    return
  }

  try {
    const document = await workspace.openTextDocument(uri)

    finding.language = document.languageId
    finding.line_text = finding.line - 1 <= document.lineCount ? document.lineAt(finding.line - 1).text : '[Line out of range]'
  } catch {
    finding.line_text = '[File not found or unreadable]'
  }
}

const showFindings = (findings: Finding[], count: number) => {
  WorkspaceState.findingList = findings
  WorkspaceState.findingsCount = count

  treeDataProviderFinding.updateList()

  applyDecorationsFinding()
}

const getFindings = async (folder: WorkspaceFolder, assets: Asset[], collected: Finding[], countBefore: number): Promise<number> => {
  const settings = getSettings()
  let count = 0

  for (let page = 1, pages = 1; page <= pages; page++) {
    const response = await FindingApi.getList({
      triage_status__in: settings.filter.triageStatuses
        .map(item => triageStatusTitleMapReverse[item])
        .filter(item => item),
      severity__in: settings.filter.severity
        .map(item => severityTitleEmojiMapReverse[item])
        .filter(item => item !== undefined),
      assets__in: {
        [AssetType.REPOSITORY]: assets
          .map(item => item.value)
          .filter((item, index, array) => array.indexOf(item) === index),
      },
      page,
      slice_indexes: page === 1 ? undefined : [0, settings.filter.maxFindings - 1],
      ordering: '-severity',
    })

    if (page === 1) count = response.data.count
    pages = response.data.pages_count

    outputChannel.appendLine(`Findings for ${ folder.name }: ${ response.data.count }`)

    for (const finding of response.data.results) {
      finding.root = folder.uri.toString()
      await readLine(finding)
    }

    collected.push(...response.data.results)

    showFindings(collected, countBefore + count)
  }

  return count
}

type FolderFound = Extract<FolderLookup, {assets: Asset[]}>

type FolderMissing = Exclude<FolderLookup, FolderFound>

const isFound = (lookup: FolderLookup): lookup is FolderFound => 'assets' in lookup

const doUpdate = async () => {
  outputChannel.appendLine('Start vulnerability checking')

  setPortalStatus(PortalStatus.LOADING)

  const folders = workspace.workspaceFolders ?? []

  if (!folders.length) {
    setPortalStatus(PortalStatus.NO_REPOSITORY, 'Open a git repository to see its findings')
    return
  }

  const lookups = await Promise.all(folders.map(lookUpFolder))
  const found = lookups.filter(isFound)
  const missing = lookups.filter((lookup): lookup is FolderMissing => !isFound(lookup))

  missing.forEach(lookup => outputChannel.appendLine(lookup.message))

  if (!found.length) {
    showFindings([], 0)

    const notFound = missing.find(lookup => lookup.status === PortalStatus.NOT_FOUND)

    if (folders.length === 1) setPortalStatus(missing[0].status, missing[0].message)
    else setPortalStatus(notFound ? PortalStatus.NOT_FOUND : PortalStatus.NO_REPOSITORY, notFound ? 'None of the folders is in the portal' : 'None of the folders has a git remote')

    return
  }

  const collected: Finding[] = []
  let count = 0

  for (const {folder, assets} of found) count += await getFindings(folder, assets, collected, count)

  showFindings(collected, count)

  setPortalStatus(PortalStatus.LOADED, missing.length ? `Not in the portal: ${ missing.map(lookup => lookup.folder.name).join(', ') }` : undefined)

  outputChannel.appendLine('Vulnerability checking completed')
}

const reportError = (error: unknown) => {
  const status = error instanceof ApiError ? error.response.status : undefined
  const portalUrl = getPortalUrl()

  outputChannel.appendLine(`Failed to load findings: ${ error instanceof Error ? error.message : JSON.stringify(error) }`)

  if (status !== undefined && AUTH_FAILED.includes(status)) {
    setPortalStatus(PortalStatus.FAILED, 'The portal did not accept the token')
    window.showErrorMessage(`${ portalUrl } did not accept the token. Connect again with a token from your profile in the portal.`, CONNECT)
      .then(selection => {
        if (selection) commands.executeCommand(CommandName.CONNECT)
      })
    return
  }

  const message = status === undefined ? `Could not reach ${ portalUrl }` : `The portal answered ${ status }`

  setPortalStatus(PortalStatus.FAILED, message)
  window.showErrorMessage(`Failed to load findings: ${ message }.`, OPEN_SETTINGS, SHOW_LOG)
    .then(selection => {
      if (selection === OPEN_SETTINGS) commands.executeCommand(CommandName.CONFIGURE)
      if (selection === SHOW_LOG) outputChannel.show()
    })
}

export const updateConfiguredContext = () => {
  const configured = isConfigured()

  commands.executeCommand('setContext', 'portal.configured', configured)
  treeDataProviderFinding.updateHeader()

  return configured
}

export const checkFindings = async () => {
  if (!updateConfiguredContext()) return

  await window.withProgress({location: {viewId: ViewName.FINDINGS}}, doUpdate)
    .then(undefined, reportError)
}
