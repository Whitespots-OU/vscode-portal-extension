import {type CancellationToken, type Progress, ProgressLocation, StatusBarAlignment, type WorkspaceFolder, commands, window, workspace} from 'vscode'

import {spawn} from 'child_process'
import {createInterface} from 'readline'

import {getPortalUrl, getToken} from '@/models/Settings'
import {CommandName, ViewName} from '@/package'
import {outputChannel} from '@/utils/OutputChannel'

import './LocalScanDiagnostics'
import {
  LocalScanStatus,
  addLocalScanFindings,
  downloadLocalScanJob,
  failLocalScanCheck,
  finishLocalScan,
  finishLocalScanJob,
  localScan,
  localScanActivity,
  localScanPercent,
  localScanProgress,
  localScanners,
  onDidChangeLocalScan,
  reportLocalScanJob,
  setLocalScanJobs,
  settledScanners,
  startLocalScan,
  startLocalScanJob,
} from './LocalScanResults'
import {RUNNER_PROTOCOL, type RunnerEvent, parseRunnerEvent} from './RunnerEvents'
import {ensureRunner} from './RunnerInstaller'

export enum ScanSelection {
  CHANGES = 'changes',
  STAGED = 'staged',
}

const EXIT_BLOCKING = 1
const JOB_FINISHED = 'FINISHED'
const STOPPED = 'stopped: '

const SHOW_FINDINGS = 'Show Findings'
const SHOW_PROBLEMS = 'Show Problems'
const SHOW_LOG = 'Show Log'

const runnerLog = window.createOutputChannel('auditor-cli', 'log')

const statusBar = window.createStatusBarItem(StatusBarAlignment.Left)

const showStatus = (text: string, tooltip: string, command: string) => {
  statusBar.text = text
  statusBar.tooltip = tooltip
  statusBar.command = command
  statusBar.show()
}

const showFindings = () => commands.executeCommand(`${ ViewName.FINDINGS }.focus`)

const plural = (count: number, word: string) => `${ count } ${ word }${ count === 1 ? '' : 's' }`

const runnerEnv = (): NodeJS.ProcessEnv => {
  return {
    ...process.env,
    AUDITOR_CLI_URL: getPortalUrl(),
    AUDITOR_CLI_TOKEN: getToken(),
  }
}

const findWorkspaceFolder = (): WorkspaceFolder | undefined => {
  const active = window.activeTextEditor?.document.uri

  return (active && workspace.getWorkspaceFolder(active)) || workspace.workspaceFolders?.[0]
}

type ScanResult = {
  exitCode: number | null
  cancelled: boolean
  blocking: number
  errors: string[]
  warnings: string[]
  findings: Promise<void>[]
}

const handleEvent = (event: RunnerEvent, result: ScanResult) => {
  switch (event.event) {
    case 'plan':
      if (event.protocol !== RUNNER_PROTOCOL) runnerLog.appendLine(`Unexpected runner protocol ${ event.protocol }`)
      runnerLog.appendLine(`${ event.name } · ${ event.product } (${ event.repository }): ${ event.jobs.length } jobs, ${ event.changed_files } changed files`)
      event.skipped.forEach(item => runnerLog.appendLine(`skip ${ item.job }: ${ item.reason }`))
      setLocalScanJobs(event.jobs, event.technical_jobs ?? [])
      break
    case 'image_pull':
      downloadLocalScanJob(event.job)
      runnerLog.appendLine(`Downloading ${ event.image }`)
      break
    case 'job_started':
      startLocalScanJob(event.job)
      runnerLog.appendLine(`▶ ${ event.job }`)
      break
    case 'job_finished':
      runnerLog.appendLine(`${ event.job } ${ event.status } in ${ Math.round(event.seconds ?? 0) }s`)
      finishLocalScanJob(event.job, event.status === JOB_FINISHED, event.seconds)
      break
    case 'log':
      runnerLog.appendLine(`[${ event.job }] ${ event.line }`)
      break
    case 'report':
      reportLocalScanJob(event.job)
      break
    case 'findings':
      result.findings.push(addLocalScanFindings(event.job, event.scan_type, event.findings ?? []))
      runnerLog.appendLine(`check ${ event.scan_type }: ${ JSON.stringify(event.counts) }, ${ event.blocking } blocking`)
      break
    case 'warning':
      if (event.job) failLocalScanCheck(event.job)
      result.warnings.push(event.message)
      runnerLog.appendLine(`! ${ event.message }`)
      break
    case 'error':
      result.errors.push(event.message)
      runnerLog.appendLine(`error: ${ event.message }`)
      break
    case 'done':
      result.blocking = event.blocking
      if (event.status.startsWith(STOPPED)) result.errors.push(event.status.slice(STOPPED.length))
      runnerLog.appendLine(`${ event.status }: ${ event.reports } reports in ${ event.reports_dir }`)
      break
  }
}

const runScan = (runner: string, folder: WorkspaceFolder, selection: ScanSelection, token: CancellationToken) => {
  return new Promise<ScanResult>((resolve, reject) => {
    const args = ['run', '--json', ...(selection === ScanSelection.STAGED ? ['--staged'] : [])]
    const child = spawn(runner, args, {cwd: folder.uri.fsPath, env: runnerEnv()})
    const result: ScanResult = {exitCode: null, cancelled: false, blocking: 0, errors: [], warnings: [], findings: []}

    token.onCancellationRequested(() => {
      result.cancelled = true
      child.kill()
    })

    createInterface({input: child.stdout}).on('line', line => {
      const event = parseRunnerEvent(line)

      if (event) handleEvent(event, result)
      else runnerLog.appendLine(line)
    })

    createInterface({input: child.stderr}).on('line', line => runnerLog.appendLine(line))

    child.on('error', reject)
    child.on('close', code => {
      result.exitCode = code
      Promise.all(result.findings).then(() => resolve(result), reject)
    })
  })
}

const failureMessage = (result: ScanResult) => result.errors.at(-1) ?? result.warnings.at(-1) ?? `auditor-cli exited with ${ result.exitCode }`

const reportFailure = (message: string) => {
  finishLocalScan(LocalScanStatus.FAILED, message)
  showStatus('$(warning) Scan failed', `Local scan failed: ${ message }`, CommandName.SHOW_RUNNER_LOG)
  window.showErrorMessage(`Local scan failed: ${ message }`, SHOW_LOG)
    .then(selection => {
      if (selection) runnerLog.show()
    })
}

const reportResult = (result: ScanResult) => {
  if (result.cancelled) {
    finishLocalScan(LocalScanStatus.CANCELLED)
    showStatus('$(circle-slash) Scan cancelled', 'Scan your changes again', CommandName.SCAN_CHANGES)
    return
  }

  if (result.exitCode !== 0 && result.exitCode !== EXIT_BLOCKING) {
    reportFailure(failureMessage(result))
    return
  }

  finishLocalScan(LocalScanStatus.DONE)

  const found = localScan.findings.length

  if (result.exitCode === 0) {
    showStatus('$(pass) No blocking findings', 'No blocking findings in your changes. Scan again', CommandName.SCAN_CHANGES)
    window.showInformationMessage(found ? `${ plural(found, 'finding') } in your changes, none blocking` : 'No findings in your changes', ...found ? [SHOW_FINDINGS] : [])
      .then(selection => {
        if (selection) showFindings()
      })
    return
  }

  const blocking = plural(result.blocking, 'blocking finding')

  showStatus(`$(error) ${ result.blocking } blocking`, `${ blocking } in your changes. Show them`, `${ ViewName.FINDINGS }.focus`)
  window.showErrorMessage(`${ blocking } in your changes`, SHOW_FINDINGS, SHOW_PROBLEMS)
    .then(selection => {
      if (selection === SHOW_FINDINGS) showFindings()
      if (selection === SHOW_PROBLEMS) commands.executeCommand('workbench.actions.view.problems')
    })
}

const createProgressReporter = (progress: Progress<{message?: string, increment?: number}>) => {
  let reported = 0

  return () => {
    const percent = localScanPercent()

    reportProgress(progress, percent === undefined ? undefined : percent - reported)
    reported = percent ?? 0
  }
}

const reportProgress = (progress: Progress<{message?: string, increment?: number}>, increment: number | undefined) => {
  const message = [localScanProgress(), localScanActivity()].filter(Boolean).join(' · ')

  progress.report({message, increment})
  showStatus(`$(sync~spin) Scanning ${ localScanners().length ? `${ settledScanners() }/${ localScanners().length }` : '' }`.trimEnd(), message, CommandName.SHOW_RUNNER_LOG)
}

export const showRunnerLog = () => runnerLog.show()

let running = false

export const scanLocally = async (selection: ScanSelection) => {
  if (running) {
    window.showInformationMessage('A local scan is already running')
    return
  }

  const folder = findWorkspaceFolder()

  if (!folder) {
    window.showErrorMessage('Open a folder to scan your changes.')
    return
  }

  running = true

  await window.withProgress(
    {location: ProgressLocation.Notification, title: selection === ScanSelection.STAGED ? 'Scanning staged changes' : 'Scanning your changes', cancellable: true},
    async (progress, token) => {
      const subscription = onDidChangeLocalScan(createProgressReporter(progress))

      const result = await (async () => {
        startLocalScan(folder.uri)

        const runner = await ensureRunner()

        runnerLog.appendLine(`$ ${ runner } run --json${ selection === ScanSelection.STAGED ? ' --staged' : '' }`)

        return await runScan(runner, folder, selection, token)
      })().finally(() => subscription.dispose())

      reportResult(result)
    },
  )
    .then(undefined, (error: Error) => {
      outputChannel.appendLine(`Local scan failed: ${ error.message }`)
      reportFailure(error.message)
    })
    .then(() => {
      running = false
    })
}

const runOnce = (runner: string, args: string[], cwd: string, input?: string) => {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(runner, args, {cwd, env: runnerEnv()})
    let output = ''

    child.stdout.on('data', chunk => output += chunk)
    child.stderr.on('data', chunk => output += chunk)
    child.on('error', reject)
    child.on('close', code => code === 0 ? resolve(output.trim()) : reject(new Error(output.trim() || `exit ${ code }`)))

    child.stdin.end(input)
  })
}

export const installPreCommitHook = async () => {
  const folder = findWorkspaceFolder()

  if (!folder) {
    window.showErrorMessage('Open a folder to install the pre-commit hook.')
    return
  }

  const confirmed = await window.showInformationMessage(
    'Install a pre-commit hook that scans staged changes?',
    {modal: true, detail: 'Each commit runs auditor-cli on the staged changes and stops on blocking findings. auditor-cli signs in to the portal with your token, stored in the OS keychain.'},
    'Install',
  )

  if (!confirmed) return

  try {
    const runner = await ensureRunner()

    runnerLog.appendLine(await runOnce(runner, ['login', '--url', getPortalUrl()], folder.uri.fsPath, getToken() + '\n'))
    runnerLog.appendLine(await runOnce(runner, ['hook', 'install'], folder.uri.fsPath))

    window.showInformationMessage('Pre-commit hook installed: commits with blocking findings will stop.')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)

    outputChannel.appendLine(`Failed to install the pre-commit hook: ${ message }`)
    window.showErrorMessage(`Failed to install the pre-commit hook: ${ message }`, SHOW_LOG)
      .then(selection => {
        if (selection) runnerLog.show()
      })
  }
}
