import {Diagnostic, DiagnosticSeverity, Position, Range, Uri, languages} from 'vscode'

import {getPortalUrl} from '@/models/Settings'

import {type LocalScanFinding, localFindingUri, localScan, onDidChangeLocalScan} from './LocalScanResults'
import {verdictTitle} from './RunnerEvents'

export const localScanDiagnostics = languages.createDiagnosticCollection('auditor-cli')

const findingRange = (finding: LocalScanFinding): Range => {
  const line = Math.max((finding.line ?? 1) - 1, 0)

  return new Range(new Position(line, 0), new Position(line, Number.MAX_SAFE_INTEGER))
}

const diagnosticCode = (finding: LocalScanFinding): Diagnostic['code'] => {
  if (finding.finding_id !== null) {
    return {value: `finding ${ finding.finding_id }`, target: Uri.parse(`${ getPortalUrl() }/findings/${ finding.finding_id }`)}
  }

  const [rule] = finding.rule_ids

  if (rule !== undefined) return {value: `rule ${ rule }`, target: Uri.parse(`${ getPortalUrl() }/autovalidator/rule/${ rule }`)}
}

const toDiagnostic = (finding: LocalScanFinding): Diagnostic => {
  const diagnostic = new Diagnostic(
    findingRange(finding),
    `${ finding.name } (${ finding.severity.toLowerCase() }, ${ verdictTitle(finding) })`,
    DiagnosticSeverity.Error,
  )

  diagnostic.source = finding.scanType
  diagnostic.code = diagnosticCode(finding)

  return diagnostic
}

const updateDiagnostics = () => {
  const byFile = new Map<string, Diagnostic[]>()

  for (const finding of localScan.findings) {
    const uri = finding.blocking && !finding.outdated ? localFindingUri(finding)?.toString() : undefined

    if (uri) byFile.set(uri, [...byFile.get(uri) ?? [], toDiagnostic(finding)])
  }

  localScanDiagnostics.clear()
  localScanDiagnostics.set([...byFile].map(([uri, diagnostics]) => [Uri.parse(uri), diagnostics]))
}

onDidChangeLocalScan(updateDiagnostics)
