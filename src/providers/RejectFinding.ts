import {Uri, commands, window} from 'vscode'

import WorkspaceState from '@/utils/WorkspaceState'

import AutovalidatorApi, {type QueryParamsAutovalidatorRule} from '@/api/modules/AutovalidatorApi'
import FindingApi from '@/api/modules/FindingApi'
import {AutovalidatorAction} from '@/models/Autovalidator'
import {getPortalUrl} from '@/models/Settings'
import {TriageStatus} from '@/models/TriageStatus'
import {CommandName} from '@/package'
import {removeLocalFindings} from '@/runner/LocalScanResults'
import {getGitEmail} from '@/utils/GitConfig'
import {outputChannel} from '@/utils/OutputChannel'

import {applyDecorationsFinding} from './DecorationsFinding'
import {findingFacts, resolveTarget} from './FindingTarget'
import {treeDataProviderFinding} from './TreeDataProviderFinding'

const VIEW_RULE = 'View Rule'
const VIEW_RULES = 'View Rules'

const removePortalFindings = (predicate: (finding: {id: number, name: string, file_path: string | null}) => boolean) => {
  const findings = WorkspaceState.findingList.filter(finding => !predicate(finding))

  if (findings.length === WorkspaceState.findingList.length) return

  WorkspaceState.findingList = findings
  treeDataProviderFinding.updateList()
  applyDecorationsFinding()
}

const fail = (message: string) => {
  outputChannel.appendLine(message)
  window.showErrorMessage(message)
}

const rejectInPortal = async (id: number, name: string) => {
  outputChannel.appendLine(`Reject finding ${ id }`)

  const email = await getGitEmail()

  await Promise.all([
    FindingApi.setStatus(id, TriageStatus.REJECTED, undefined),
    FindingApi.addTag(id, {name: 'rejected_by_developer'}),
    email ? FindingApi.addTag(id, {name: email}) : undefined,
  ])

  removePortalFindings(finding => finding.id === id)
  removeLocalFindings(finding => finding.finding_id === id)

  window.showInformationMessage(`Rejected ${ name }`)
}

export const rejectFinding = async (argument: unknown) => {
  const target = resolveTarget(argument)
  const facts = target && findingFacts(target)

  if (!facts?.portalId) return

  await rejectInPortal(facts.portalId, facts.name).catch(() => fail(`Failed to reject ${ facts.name }`))
}

const existingRules = async (name: string, filePath: string) => {
  const queryParams: QueryParamsAutovalidatorRule = {action_choices: `${ AutovalidatorAction.REJECT }`, search: `"${ name }" "${ filePath }"`}
  const rules = await AutovalidatorApi.get(queryParams)

  const matching = rules.data.results.filter(item =>
    item.instructions[0]?.field === 'Finding__name' &&
      item.instructions[0]?.value === name &&
      item.instructions[1]?.field === 'Finding__file_path' &&
      item.instructions[1]?.value === filePath,
  )

  return {matching, link: `${ getPortalUrl() }/autovalidator?${ new URLSearchParams(queryParams).toString() }`}
}

const createRule = async (name: string, filePath: string) => {
  const email = await getGitEmail()

  return AutovalidatorApi.create({
    id: undefined as never,
    is_active: true,
    action_choices: AutovalidatorAction.REJECT,
    instructions: [
      {id: undefined as never, field: 'Finding__name', value: name, negate: false, regex: false},
      {id: undefined as never, field: 'Finding__file_path', value: filePath, negate: false, regex: false},
    ],
    tags: ['rejected_by_developer', ...(email ? [email] : [])],
    groups: [],
    allow_all_products: true,
    issues_auto_create_on_verify: false,
    affected_products_cluster: null,
    read_only: false,
  })
}

const openLink = (link: string) => commands.executeCommand('vscode.open', Uri.parse(link))

export const rejectFindingForever = async (argument: unknown) => {
  const target = resolveTarget(argument)
  const facts = target && findingFacts(target)
  const filePath = facts?.filePath

  if (!facts || !filePath) return

  const confirmed = await window.showWarningMessage(
    `Always reject ${ facts.name } in ${ filePath }?`,
    {modal: true, detail: 'The portal gets a rule that rejects findings with this name in this file, in every product, including the ones scans find later.'},
    'Create Rule',
  )

  if (!confirmed) return

  try {
    const {matching, link} = await existingRules(facts.name, filePath)

    if (matching.length) {
      window.showWarningMessage(`The portal already has ${ matching.length === 1 ? 'a rule' : `${ matching.length } rules` } for this finding`, VIEW_RULES)
        .then(selection => selection && openLink(link))
      return
    }

    const response = await createRule(facts.name, filePath)

    outputChannel.appendLine(`Created rule ${ response.data.id } to reject ${ facts.name } in ${ filePath }`)

    removePortalFindings(finding => finding.name === facts.name && finding.file_path === filePath)
    removeLocalFindings(finding => finding.name === facts.name && finding.file_path === filePath)

    window.showInformationMessage(`${ facts.name } in ${ filePath } is now always rejected`, VIEW_RULE)
      .then(selection => selection && openLink(`${ getPortalUrl() }/autovalidator/rule/${ response.data.id }`))

    if (facts.portalId && facts.rejectable) await rejectInPortal(facts.portalId, facts.name)
  } catch {
    fail(`Failed to create a rule that rejects ${ facts.name } in ${ filePath }`)
  }
}

export const registerRejectFinding = () => [
  commands.registerCommand(CommandName.REJECT_FINDING, rejectFinding),
  commands.registerCommand(CommandName.REJECT_FINDING_FOREVER, rejectFindingForever),
]
