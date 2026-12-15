import {CodeAction, CodeActionKind, type CodeActionProvider, type Diagnostic, type Range, type TextDocument, languages} from 'vscode'

import {localFindingsInFile} from '@/runner/LocalScanResults'

import {FindingActionKind, findingActions} from './FindingActions'
import {type FindingTarget, findingFacts} from './FindingTarget'
import {portalFindingsInFile} from './TreeDataProviderFinding'

const ORDER = [FindingActionKind.FIX, FindingActionKind.DETAILS, FindingActionKind.PORTAL, FindingActionKind.REJECT, FindingActionKind.REJECT_FOREVER]

const targetsOnLines = (document: TextDocument, range: Range): FindingTarget[] => {
  const onLines = (line: number | null) => line !== null && line - 1 >= range.start.line && line - 1 <= range.end.line
  const local = localFindingsInFile(document.uri).filter(finding => onLines(finding.line))
  const merged = new Set(local.flatMap(finding => finding.finding_id ?? []))
  const portal = portalFindingsInFile(document.uri).filter(finding => onLines(finding.line) && !merged.has(finding.id))

  return [...local.map(finding => ({kind: 'local', finding}) as const), ...portal.map(finding => ({kind: 'portal', finding}) as const)]
}

const matchingDiagnostics = (target: FindingTarget, diagnostics: readonly Diagnostic[]): Diagnostic[] => {
  if (target.kind !== 'local') return []

  return diagnostics.filter(diagnostic => diagnostic.source === target.finding.scanType && diagnostic.range.start.line === (target.finding.line ?? 1) - 1)
}

const codeActionProvider: CodeActionProvider = {
  provideCodeActions(document, range, context) {
    return targetsOnLines(document, range).flatMap(target => {
      const {name} = findingFacts(target)
      const diagnostics = matchingDiagnostics(target, context.diagnostics)

      return findingActions(target)
        .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
        .map(action => {
          const codeAction = new CodeAction(`${ action.title }: ${ name }`, CodeActionKind.QuickFix)

          codeAction.command = action.command
          codeAction.diagnostics = diagnostics

          return codeAction
        })
    })
  },
}

export const registerCodeActionsFinding = () => [
  languages.registerCodeActionsProvider({scheme: 'file'}, codeActionProvider, {providedCodeActionKinds: [CodeActionKind.QuickFix]}),
]
