# Whitespots Application Security Extension

[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/Whitespots.whitespots-application-security?label=VS%20Code%20Marketplace&logo=visualstudiocode)](https://marketplace.visualstudio.com/items?itemName=Whitespots.whitespots-application-security)
[![Installs](https://img.shields.io/visual-studio-marketplace/i/Whitespots.whitespots-application-security)](https://marketplace.visualstudio.com/items?itemName=Whitespots.whitespots-application-security)
[![Rating](https://img.shields.io/visual-studio-marketplace/r/Whitespots.whitespots-application-security)](https://marketplace.visualstudio.com/items?itemName=Whitespots.whitespots-application-security)
[![GitHub Stars](https://img.shields.io/github/stars/Whitespots-OU/vscode-portal-extension?style=social)](https://github.com/Whitespots-OU/vscode-portal-extension/stargazers)

**Description**: A Visual Studio Code extension to integrate with the [Whitespots Application Security Portal](https://whitespots.io/) and display vulnerabilities related to the current repository.

**Documentation**: [IDE integration guide](https://whitespots.io/docs/appsec-portal/integrations/ide) · [IDE integrations](https://whitespots.io/ide-integration)

---

## 🛡️ Overview

The **Whitespots Application Security Extension** brings vulnerability insights directly into your VS Code workspace. It connects to your instance of the **Whitespots Application Security Portal** and retrieves detailed information about security issues discovered in your current project repository.

This tool is ideal for developers who want to:

- See real-time vulnerability data in their code editor
- Quickly identify and fix security issues
- Stay in sync with the Portal’s scan results

---

## 🚀 Features

- 🔗 Connect your local project to a Whitespots Portal instance
- 📂 Automatically detect the current repository and fetch related vulnerabilities
- 🛠️ View issue descriptions, severity, file paths, and remediation tips
- 🧭 Navigate from the vulnerability list to affected code locations
- ♻️ Refresh data with a single click
- 🔍 Scan your uncommitted changes locally before you commit, with the portal's verdict for each finding
- 🪝 Install a pre-commit hook that stops commits with blocking findings

---

## 🔧 Requirements

- Access to a Whitespots Application Security Portal instance
- Project repository asset registered and scanned in the Portal
- Internet access to communicate with the Portal API

---

## 🔌 Installation

1. Open **Visual Studio Code**
2. Go to the **Extensions** sidebar (`Ctrl+Shift+X`)
3. Search for **"Whitespots Security"**
4. Click **Install**

---

## 🛠️ Usage

1. Open a project folder in **Visual Studio Code**
2. Click on the **Whitespots Security** icon in the sidebar to open the extension panel
3. Click **Connect**, or the **Open in VS Code** button on the IDE integration page of the portal, and enter:
   - **External URL** – the External URL of your Whitespots Application Security Portal instance
   - **API token** – the API token from your profile in the portal

Once connected, the extension will automatically retrieve and display vulnerabilities related to the current repository.
Connect checks the token with the portal before it saves it. New here? The **Get started** walkthrough (linked from
the view) goes through connecting, scanning and the pre-commit hook.

The URL is the `portal.base.url` setting. The token is kept in VS Code's secret storage (the OS keychain on desktop),
not in your settings. Earlier versions kept it in the `portal.base.token` setting: the extension moves a token found
there into the secret storage the first time it starts and removes it from settings. **Portal: Disconnect from the
portal** forgets the token; **Portal: Connect to the portal** replaces it.

### Scan your changes

The **Findings** view has two parts: **Your changes** and **Portal findings**. Click **Scan your changes** (or ▶ in the
view's title, or run **Portal: Scan changes locally**) to run the portal's scanners on your uncommitted changes on your
machine. The extension downloads `auditor-cli` from your portal the first time and runs the scanners in Docker, so
Docker has to be running.

While it scans, the view, the status bar and the notification show how many jobs are done and what runs now;
**Cancel** in the notification stops the scan. Each finding in your changes is checked against the portal: findings
the portal would block show as errors in the editor and in **Problems**, and the status bar shows how many there are.

**Portal: Scan staged changes locally** scans only what you staged, and **Portal: Install pre-commit hook** runs that
scan on every commit. **Portal: Show local scan log** opens the `auditor-cli` output.

### Act on a finding

Hovering a finding in the editor shows its severity and whether the portal blocks it, with links to act on it. The
same actions are in the lightbulb (`Ctrl+.`, `Cmd+.` on macOS, on the line) and in the finding's context menu in the
**Findings** view:

- **Details** opens the scanner's full description beside the code (also ⓘ next to the finding).
- **Fix with AI** opens your editor's chat in agent mode with the finding and its description filled in, for you to
  review and send. It shows only when a chat model is available, for example with GitHub Copilot.
- **Open in portal** opens the finding in the portal, for findings the portal already has.
- **Reject** marks a finding rejected in the portal.
- **Always reject** asks first, then creates a portal rule that rejects findings with this name in this file, in every
  product, including the ones later scans find.

The **Findings** view groups findings by file or by severity (the button in its title), and the filter button picks
which severities and triage statuses of portal findings to show. With several folders open, each folder's repository
is looked up in the portal.

---

## 🧪 Development & Contributions

This extension is developed and maintained by **Whitespots**.

For feature requests, feedback, or support inquiries, please contact us at [sales@whitespots.io](mailto:sales@whitespots.io).

---

## 📄 License

MIT License  
© Whitespots