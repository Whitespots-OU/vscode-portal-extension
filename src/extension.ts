import {type ExtensionContext, Uri, commands, env, window, workspace} from 'vscode'

import {brand} from './brand'
import {disconnect, initToken, moveLegacyToken, parseSettingsSetup} from './models/Settings'
import {CommandName, SETTINGS_KEY} from './package'
import {checkFindings} from './providers/CheckFindings'
import {registerCodeActionsFinding} from './providers/CodeActionsFinding'
import {connect, setupSettings} from './providers/Connect'
import {applyDecorationsFinding} from './providers/DecorationsFinding'
import {registerFilterFindings} from './providers/FilterFindings'
import {registerFindingActions} from './providers/FindingActions'
import {registerFindingDetails} from './providers/FindingDetails'
import {registerFixWithAi} from './providers/FixWithAi'
import {registerRejectFinding} from './providers/RejectFinding'
import {GroupBy, restoreGroupBy, setGroupBy} from './providers/TreeDataProviderFinding'
import {ScanSelection, installPreCommitHook, scanLocally, showRunnerLog} from './runner/LocalScan'
import {trackLocalFindings} from './runner/LocalScanResults'
import {setContext} from './utils/Context'
import {outputChannel} from './utils/OutputChannel'

export async function activate(context: ExtensionContext) {
  setContext(context)

  await initToken(context)

  commands.registerCommand(CommandName.SETUP, setupSettings)

  const disposable = window.registerUriHandler({
    handleUri(uri: Uri) {
      outputChannel.appendLine(`Handle URI: ${ uri.path }`)

      const settingsSetup = parseSettingsSetup(Object.fromEntries(new URLSearchParams(uri.query).entries()))

      if (!settingsSetup) return

      commands.executeCommand(CommandName.SETUP, settingsSetup)
    },
  })

  context.subscriptions.push(disposable)

  commands.registerCommand(CommandName.CONFIGURE, () => {
    commands.executeCommand('workbench.action.openSettings', SETTINGS_KEY)
  })

  commands.registerCommand(CommandName.CONNECT, connect)

  commands.registerCommand(CommandName.DISCONNECT, disconnect)

  commands.registerCommand(CommandName.CHECK_FINDINGS, checkFindings)

  commands.registerCommand(CommandName.SCAN_CHANGES, () => scanLocally(ScanSelection.CHANGES))

  commands.registerCommand(CommandName.SCAN_STAGED, () => scanLocally(ScanSelection.STAGED))

  commands.registerCommand(CommandName.INSTALL_HOOK, installPreCommitHook)

  commands.registerCommand(CommandName.SHOW_RUNNER_LOG, showRunnerLog)

  context.subscriptions.push(
    ...registerFindingDetails(),
    ...registerFindingActions(),
    ...registerFixWithAi(),
    ...registerRejectFinding(),
    ...registerCodeActionsFinding(),
    ...registerFilterFindings(),
    commands.registerCommand(CommandName.GROUP_BY_FILE, () => setGroupBy(GroupBy.FILE)),
    commands.registerCommand(CommandName.GROUP_BY_SEVERITY, () => setGroupBy(GroupBy.SEVERITY)),
  )

  const docsUrl = brand.docsUrl
  if (docsUrl) context.subscriptions.push(commands.registerCommand(CommandName.OPEN_DOCS, () => env.openExternal(Uri.parse(docsUrl))))

  restoreGroupBy()

  commands.executeCommand(CommandName.CHECK_FINDINGS)

  workspace.onDidChangeConfiguration(event => {
    if (event.affectsConfiguration(`${ SETTINGS_KEY }.base.token`)) moveLegacyToken()
    if (event.affectsConfiguration(`${ SETTINGS_KEY }.base`) || event.affectsConfiguration(`${ SETTINGS_KEY }.filter`)) commands.executeCommand(CommandName.CHECK_FINDINGS)
  }, null, context.subscriptions)

  workspace.onDidChangeWorkspaceFolders(() => commands.executeCommand(CommandName.CHECK_FINDINGS), null, context.subscriptions)

  window.onDidChangeActiveTextEditor(applyDecorationsFinding, null, context.subscriptions)

  workspace.onDidChangeTextDocument(e => {
    trackLocalFindings(e)

    const editor = window.activeTextEditor

    if (!editor || (e.document !== editor.document)) return

    applyDecorationsFinding()
  }, null, context.subscriptions)
}

export function deactivate() {
}
