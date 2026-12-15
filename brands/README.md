# Brands

One source tree builds the extension under several names. Each folder here is a brand:

| File | What it sets |
| --- | --- |
| `brand.json` | `name` and `publisher` (together the Marketplace id), `displayName` (also the settings title, the output channel and the "Source" of notifications), `description`, `viewTitle` (the activity bar container) an optional `repository`, an optional `galleryBanner` (`color`, `theme`) for the Marketplace page header, and an optional `docsUrl`: the brand's public IDE docs page, linked from each walkthrough step and the Findings view's **Open documentation** action |
| `logo.png` | the Marketplace and Extensions view icon, 128 × 128 or larger |
| `activity.svg` | the activity bar icon, single colour (`currentColor`) |
| `README.md` | optional: the Marketplace page; without it the root `README.md` is used |

`BRAND=<folder> npm run build` builds one brand into `extension/` (default `whitespots`), and
`npm run package:brands [brand...]` packages every brand, or the named ones, into `dist/<brand>.vsix`.

What stays shared: command ids, the `portal.*` settings and the secret storage key. Two brands installed in one
VS Code would clash on them, so a brand is meant to replace the other, not sit next to it.

To ship a brand you need its Marketplace and Open VSX publisher accounts and tokens, and the portal of that brand
has to link to its id: `links.ide_vscode_extension_id` in the portal's locale overrides
(`<publisher>.<name>`, the **Open in VS Code** button on the IDE integration page).

`neutral` is the brand-agnostic build: "Security Portal", no vendor name. Its publisher is a placeholder until there
is an account to publish it under.
