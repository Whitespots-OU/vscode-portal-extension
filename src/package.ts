import type {Settings} from '@/models/Settings'

import {brand} from './brand'
import {severityList, severityTitleEmojiMap} from './models/Severity'
import {TriageStatus, triageStatusList, triageStatusTitleMap} from './models/TriageStatus'

export const PLUGIN_TITLE = brand.displayName

export const SETTINGS_KEY = 'portal'

export const SETTINGS_KEY_CAP = SETTINGS_KEY[0].toLocaleUpperCase() + SETTINGS_KEY.slice(1)

export enum CommandName {
  CHECK_FINDINGS = `${ SETTINGS_KEY }.checkVulnerabilities`,
  CONFIGURE = `${ SETTINGS_KEY }.configure`,
  CONNECT = `${ SETTINGS_KEY }.connect`,
  DISCONNECT = `${ SETTINGS_KEY }.disconnect`,
  REJECT_FINDING = `${ SETTINGS_KEY }.rejectFinding`,
  REJECT_FINDING_FOREVER = `${ SETTINGS_KEY }.foreverRejectFinding`,
  SETUP = `${ SETTINGS_KEY }.setup`,
  SCAN_CHANGES = `${ SETTINGS_KEY }.scanChanges`,
  SCAN_STAGED = `${ SETTINGS_KEY }.scanStaged`,
  INSTALL_HOOK = `${ SETTINGS_KEY }.installHook`,
  SHOW_RUNNER_LOG = `${ SETTINGS_KEY }.showRunnerLog`,
  SHOW_FINDING_DETAILS = `${ SETTINGS_KEY }.showFindingDetails`,
  FIX_WITH_AI = `${ SETTINGS_KEY }.fixWithAi`,
  OPEN_IN_PORTAL = `${ SETTINGS_KEY }.openInPortal`,
  FILTER_FINDINGS = `${ SETTINGS_KEY }.filterFindings`,
  GROUP_BY_FILE = `${ SETTINGS_KEY }.groupByFile`,
  GROUP_BY_SEVERITY = `${ SETTINGS_KEY }.groupBySeverity`,
  OPEN_DOCS = `${ SETTINGS_KEY }.openDocs`,
}

const WALKTHROUGH = 'getStarted'

const learnMore = brand.docsUrl ? ` [Learn more](${ brand.docsUrl })` : ''

const findingMenu = (command: CommandName, action: string, group: string) => ({
  command,
  when: `view == ${ ViewName.FINDINGS } && viewItem =~ /\\b${ action }\\b/`,
  group,
})

export enum ViewName {
  FINDINGS = `${ SETTINGS_KEY }.findings`
}

const logo = './assets/logo.png'
const icon = './assets/activity.svg'

type SettingsKeys = ObjectPaths<Settings, string | boolean | number | unknown[]>

type SettingsSchema = {
  [Key in keyof SettingsKeys as `${ typeof SETTINGS_KEY }.${ Key }`]: {
    type: string
    default: SettingsKeys[Key]
    description: string
    order: number
    enum?: unknown
    items?: unknown
    markdownDeprecationMessage?: string
  }
}

let order = 1

export default {
  name: brand.name,
  displayName: brand.displayName,
  icon: logo,
  description: brand.description,
  engines: {
    vscode: '^1.75.0',
  },
  categories: [
    'Linters',
    'Other',
  ],
  keywords: ['security', 'sast', 'secrets', 'vulnerabilities', 'appsec', 'pre-commit', 'scanner'],
  ...brand.galleryBanner && {galleryBanner: brand.galleryBanner},
  ...brand.repository && {
    repository: {type: 'git', url: brand.repository},
    bugs: {url: `${ brand.repository }/issues`},
    homepage: brand.repository,
  },
  publisher: brand.publisher,
  activationEvents: [
    'onUri',
    `onCommand:${ CommandName.SETUP }`,
  ],
  main: './extension.cjs',
  contributes: {
    commands: [
      {
        command: CommandName.CHECK_FINDINGS,
        title: 'Refresh findings',
        category: SETTINGS_KEY_CAP,
        icon: '$(refresh)',
      },
      {
        command: CommandName.CONFIGURE,
        title: 'Open settings',
        category: SETTINGS_KEY_CAP,
        icon: '$(settings-gear)',
      },
      {
        command: CommandName.CONNECT,
        title: 'Connect to the portal',
        category: SETTINGS_KEY_CAP,
      },
      {
        command: CommandName.DISCONNECT,
        title: 'Disconnect from the portal',
        category: SETTINGS_KEY_CAP,
        enablement: 'portal.configured',
      },
      {
        command: CommandName.REJECT_FINDING,
        title: 'Reject',
        category: SETTINGS_KEY_CAP,
      },
      {
        command: CommandName.REJECT_FINDING_FOREVER,
        title: 'Always reject',
        category: SETTINGS_KEY_CAP,
      },
      {
        command: CommandName.SETUP,
        title: 'Set up',
        category: SETTINGS_KEY_CAP,
      },
      {
        command: CommandName.SCAN_CHANGES,
        title: 'Scan changes locally',
        category: SETTINGS_KEY_CAP,
        icon: '$(play)',
        enablement: 'portal.configured',
      },
      {
        command: CommandName.SCAN_STAGED,
        title: 'Scan staged changes locally',
        category: SETTINGS_KEY_CAP,
        enablement: 'portal.configured',
      },
      {
        command: CommandName.INSTALL_HOOK,
        title: 'Install pre-commit hook',
        category: SETTINGS_KEY_CAP,
        enablement: 'portal.configured',
      },
      {
        command: CommandName.SHOW_RUNNER_LOG,
        title: 'Show local scan log',
        category: SETTINGS_KEY_CAP,
      },
      ...brand.docsUrl
        ? [{command: CommandName.OPEN_DOCS, title: 'Open documentation', category: SETTINGS_KEY_CAP, icon: '$(question)'}]
        : [],
      {
        command: CommandName.SHOW_FINDING_DETAILS,
        title: 'Show details',
        category: SETTINGS_KEY_CAP,
        icon: '$(info)',
      },
      {
        command: CommandName.FIX_WITH_AI,
        title: 'Fix with AI',
        category: SETTINGS_KEY_CAP,
        icon: '$(sparkle)',
      },
      {
        command: CommandName.OPEN_IN_PORTAL,
        title: 'Open in portal',
        category: SETTINGS_KEY_CAP,
        icon: '$(link-external)',
      },
      {
        command: CommandName.FILTER_FINDINGS,
        title: 'Filter portal findings',
        category: SETTINGS_KEY_CAP,
        icon: '$(filter)',
        enablement: 'portal.configured',
      },
      {
        command: CommandName.GROUP_BY_FILE,
        title: 'Group findings by file',
        category: SETTINGS_KEY_CAP,
        icon: '$(list-tree)',
      },
      {
        command: CommandName.GROUP_BY_SEVERITY,
        title: 'Group findings by severity',
        category: SETTINGS_KEY_CAP,
        icon: '$(list-ordered)',
      },
    ],
    configuration: [
      {
        title: PLUGIN_TITLE,
        properties: {
          'portal.base.url': {
            type: 'string',
            default: '',
            description: 'External URL of your Security Portal, for example https://portal.example.com',
            order: order++,
          },
          'portal.base.token': {
            type: 'string',
            default: '',
            description: 'Not used any more: the token is kept in VS Code\'s secret storage',
            markdownDeprecationMessage: `Run **${ SETTINGS_KEY_CAP }: Connect to the portal** instead. The extension moves a token found here to VS Code's secret storage and removes it from settings.`,
            order: order++,
          },
          'portal.personalization.highlight': {
            type: 'boolean',
            default: true,
            description: 'Enable vulnerability highlighting',
            order: order++,
          },
          'portal.filter.maxFindings': {
            type: 'number',
            default: 100,
            description: 'Maximum number of findings to display in the list.',
            order: order++,
            enum: [50, 100, 200],
          },
          'portal.filter.triageStatuses': {
            type: 'array',
            description: 'List of triage status to show findings',
            default: [
              triageStatusTitleMap[TriageStatus.VERIFIED],
              triageStatusTitleMap[TriageStatus.ASSIGNED],
            ],
            order: order++,
            items: {
              type: 'string',
              enum: triageStatusList.map(item => triageStatusTitleMap[item]),
              enumDescriptions: triageStatusList,
            },
          },
          'portal.filter.severity': {
            type: 'array',
            description: 'List of severities to show findings',
            default: severityList.map(item => severityTitleEmojiMap[item]),
            order: order++,
            items: {
              type: 'string',
              enum: severityList.map(item => severityTitleEmojiMap[item]),
              enumDescriptions: severityList,
            },
          },
          'portal.runner.path': {
            type: 'string',
            default: '',
            description: 'Path to an auditor-cli binary. When empty, the extension downloads the build the portal serves and keeps it in step with the portal.',
            order: order++,
          },
        } satisfies SettingsSchema,
      },
    ],
    viewsContainers: {
      activitybar: [
        {
          id: 'appsec',
          title: brand.viewTitle,
          icon,
        },
      ],
    },
    views: {
      appsec: [
        {
          id: ViewName.FINDINGS,
          name: 'Findings',
          icon,
        },
      ],
    },
    walkthroughs: [
      {
        id: WALKTHROUGH,
        title: `Get started with ${ brand.viewTitle }`,
        description: 'Catch security issues in your changes before you commit them.',
        steps: [
          {
            id: 'connect',
            title: 'Connect to your portal',
            description: `Paste the portal's external URL and an API token from your profile in the portal. VS Code keeps the token in its secret storage.${ learnMore }\n[Connect](command:${ CommandName.CONNECT })`,
            media: {svg: 'assets/walkthrough/connect.svg', altText: 'The two Connect prompts: the portal URL, then the API token'},
            completionEvents: ['onContext:portal.configured'],
          },
          {
            id: 'scan',
            title: 'Scan your changes',
            description: `auditor-cli scans your uncommitted changes on this machine and checks what it finds against the portal. Blocking findings show in the Findings view, in Problems and in the status bar.${ learnMore }\n[Scan your changes](command:${ CommandName.SCAN_CHANGES })`,
            media: {svg: 'assets/walkthrough/scan.svg', altText: 'The Findings view with two blocking findings in your changes'},
            completionEvents: [`onCommand:${ CommandName.SCAN_CHANGES }`],
          },
          {
            id: 'review',
            title: 'Fix or reject what it finds',
            description: `Hover a highlighted line, or put the cursor on it and press Ctrl+. (Cmd+. on macOS): open the scanner's full description, ask your AI chat to fix it, open it in the portal, or reject a false positive.${ learnMore }\n[Show findings](command:${ ViewName.FINDINGS }.focus)`,
            media: {svg: 'assets/walkthrough/review.svg', altText: 'The quick fix menu on a finding: Fix with AI, Details, Open in portal, Reject, Always reject'},
            completionEvents: [`onView:${ ViewName.FINDINGS }`],
          },
          {
            id: 'hook',
            title: 'Stop blocking findings at commit',
            description: `A pre-commit hook scans staged changes on every commit and stops the commit when something blocking is found.${ learnMore }\n[Install the pre-commit hook](command:${ CommandName.INSTALL_HOOK })`,
            media: {svg: 'assets/walkthrough/hook.svg', altText: 'A terminal where git commit stops on a blocking finding'},
            completionEvents: [`onCommand:${ CommandName.INSTALL_HOOK }`],
          },
        ],
      },
    ],
    viewsWelcome: [
      {
        view: ViewName.FINDINGS,
        contents: `Connect to your Security Portal to see the findings it has for this repository and to scan your changes before you commit.\n[Connect](command:${ CommandName.CONNECT })\nYou need the portal's external URL and an API token from your profile in the portal. VS Code keeps the token in its secret storage.\nNew here? [Open the walkthrough](command:workbench.action.openWalkthrough?${ encodeURIComponent(JSON.stringify(`${ brand.publisher }.${ brand.name }#${ WALKTHROUGH }`)) })`,
        when: '!portal.configured',
      },
    ],
    menus: {
      commandPalette: [
        {command: CommandName.REJECT_FINDING, when: 'false'},
        {command: CommandName.REJECT_FINDING_FOREVER, when: 'false'},
        {command: CommandName.SETUP, when: 'false'},
        {command: CommandName.SHOW_FINDING_DETAILS, when: 'false'},
        {command: CommandName.FIX_WITH_AI, when: 'false'},
        {command: CommandName.OPEN_IN_PORTAL, when: 'false'},
        {command: CommandName.GROUP_BY_FILE, when: `${ SETTINGS_KEY }.groupBy == severity`},
        {command: CommandName.GROUP_BY_SEVERITY, when: `${ SETTINGS_KEY }.groupBy != severity`},
      ],
      'view/title': [
        {
          command: CommandName.SCAN_CHANGES,
          when: `view == ${ ViewName.FINDINGS } && portal.configured`,
          group: 'navigation@1',
        },
        {
          command: CommandName.CHECK_FINDINGS,
          when: `view == ${ ViewName.FINDINGS } && portal.configured`,
          group: 'navigation@2',
        },
        {
          command: CommandName.FILTER_FINDINGS,
          when: `view == ${ ViewName.FINDINGS } && portal.configured`,
          group: 'navigation@3',
        },
        {
          command: CommandName.GROUP_BY_SEVERITY,
          when: `view == ${ ViewName.FINDINGS } && portal.configured && ${ SETTINGS_KEY }.groupBy != severity`,
          group: 'navigation@4',
        },
        {
          command: CommandName.GROUP_BY_FILE,
          when: `view == ${ ViewName.FINDINGS } && portal.configured && ${ SETTINGS_KEY }.groupBy == severity`,
          group: 'navigation@4',
        },
        {
          command: CommandName.CONFIGURE,
          when: `view == ${ ViewName.FINDINGS }`,
          group: 'navigation@5',
        },
        {
          command: CommandName.SCAN_STAGED,
          when: `view == ${ ViewName.FINDINGS } && portal.configured`,
          group: 'scan@1',
        },
        {
          command: CommandName.CONNECT,
          when: `view == ${ ViewName.FINDINGS }`,
          group: 'connection@1',
        },
        {
          command: CommandName.DISCONNECT,
          when: `view == ${ ViewName.FINDINGS } && portal.configured`,
          group: 'connection@2',
        },
        {
          command: CommandName.INSTALL_HOOK,
          when: `view == ${ ViewName.FINDINGS } && portal.configured`,
          group: 'scan@2',
        },
        {
          command: CommandName.SHOW_RUNNER_LOG,
          when: `view == ${ ViewName.FINDINGS }`,
          group: 'scan@3',
        },
        ...brand.docsUrl
          ? [{command: CommandName.OPEN_DOCS, when: `view == ${ ViewName.FINDINGS }`, group: 'help@1'}]
          : [],
      ],
      'view/item/context': [
        findingMenu(CommandName.FIX_WITH_AI, 'fix', 'inline@1'),
        findingMenu(CommandName.SHOW_FINDING_DETAILS, 'details', 'inline@2'),
        findingMenu(CommandName.SHOW_FINDING_DETAILS, 'details', '1_view@1'),
        findingMenu(CommandName.FIX_WITH_AI, 'fix', '1_view@2'),
        findingMenu(CommandName.OPEN_IN_PORTAL, 'portal', '1_view@3'),
        findingMenu(CommandName.REJECT_FINDING, 'reject', '2_triage@1'),
        findingMenu(CommandName.REJECT_FINDING_FOREVER, 'rejectForever', '2_triage@2'),
      ],
    },
  },
  capabilities: {
    virtualWorkspaces: true,
    untrustedWorkspaces: {
      supported: true,
    },
    uriHandler: true,
  },
} as const