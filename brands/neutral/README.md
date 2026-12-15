# Security Portal for VS Code

See the findings your Security Portal has for the current repository right in the editor, and scan your changes
before you commit.

---

## ⚙️ Requirements

- Visual Studio Code version 1.75.0 or newer
- Access to a Security Portal instance and an API token from your profile in it
- Docker, to scan your changes locally

---

## 🛠️ Usage

1. Open a project folder in **Visual Studio Code**
2. Click on the **Security Portal** icon in the sidebar to open the extension panel
3. Click **Connect**, or the **Open in VS Code** button on the IDE integration page of the portal, and enter:
   - **External URL** – the External URL of your Security Portal instance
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
