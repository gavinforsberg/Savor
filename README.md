# Savor

Savor is an offline recipe book for Windows 11 and macOS. Paste a recipe from your notes or a website, review the ingredients and steps, and save it to your own cookbook. No account or server is required.

[![Latest release](https://img.shields.io/github/v/release/gavinforsberg/Savor)](https://github.com/gavinforsberg/Savor/releases/latest)
[![License](https://img.shields.io/badge/license-MIT-037c61)](LICENSE)
[![Platforms](https://img.shields.io/badge/platform-Windows%20%7C%20macOS-3167ed)](#install)

## Install

| Savor 2.1.0 | Download | Installation |
| --- | --- | --- |
| Windows 11 x64 | [Windows installer (.exe)](https://github.com/gavinforsberg/Savor/releases/download/v2.1.0/Savor-Windows-x64-Setup.exe) | Run Setup, then open **Savor** from Start. |
| macOS (2.0.0) 13+ on Apple silicon or Intel | [Mac universal app (.zip)](https://github.com/gavinforsberg/Savor/releases/download/v2.0.0/Savor-Mac-Universal.zip) | Open the ZIP in Finder and drag **Savor.app** to **Applications**. |

**Windows updates** · Choose **Help → Check for Updates** in Savor 2.1.0 or later. The app checks GitHub only on request. Confirm the download, then save your work and exit Savor when prompted. The updater verifies the signed release manifest and the download’s SHA-256 hash before starting Windows Setup. Older versions need a manual download first.

These builds have no publisher signature, and the Mac app is not notarized. Your operating system may warn or block launch. See the [release notes and SHA-256 checksums](https://github.com/gavinforsberg/Savor/releases/tag/v2.1.0).

Cloning the repository gives you the source files. To run your clone with Node.js, see [Development](#development).

## Getting started

A new library starts empty. Choose **Paste recipe** to review copied text or **New recipe** for a blank form. Put each ingredient and direction on its own line. A web address on a separate line is saved as a reference. Savor doesn't fetch webpages.

- **Find a recipe.** Press `/` to search by title or ingredient. Use the arrow beside **All recipes** to filter by category. Use the heart to save a favorite.
- **Plan a shopping trip.** Check off ingredients you already have. Choose **Add to shopping list** to review the rest.
- **Cook.** Select **Cook mode** to see one step at a time. Use the arrow keys to navigate and Escape to return. Recipe checkmarks reset when you leave a recipe. Shopping items stay until removed.

## Privacy, transfers and recovery

Recipes, photos, favorites and shopping lists stay in a local SQLite database. There is no automatic sync. Choose **File → Show data folder** to find `savor.sqlite3` and the `Backups` directory.

- Windows uses `%LOCALAPPDATA%\app.savor.cookbook`.
- macOS uses `~/Library/Application Support/app.savor.cookbook`.

Existing libraries are preserved. If a previous desktop edition saved `cookbook.json` in its original location, Savor imports it once on first launch and leaves the original untouched.

Use **File → Export backup** to transfer a copy between devices. On the destination, choose **File → Import cookbook**. **Merge** keeps existing items and adds new or changed recipes. **Replace** requires a second confirmation and restores the whole file. Export a backup first if you want to keep the existing library.

Up to seven daily recovery copies are retained. Savor writes a copy on the first save of the day and refreshes it when you close the app normally. Choose **File → Import recovery copy** to recover one. The database and JSON backups are unencrypted and may include deleted recipes. Keep exports outside your source checkout. The [example backup](examples/empty-cookbook.json) contains no recipes or shopping items.

## Development

See [Windows update signing](updates/README.md) before publishing a release.

Use Node.js 24 and npm. From the repository root run

```sh
npm ci
npm test
npm start
```

The desktop window uses Electron. Its sandboxed renderer communicates with the main process through `preload.cjs`. The main process owns SQLite, native file dialogs and backups. Opening `index.html` directly is unsupported.

### Build the desktop packages

Use Python 3.11 or later and a clean checkout. Download the matching [Electron 45.8.0 runtime archives](https://github.com/electron/electron/releases/tag/v45.8.0) and `SHASUMS256.txt` into `.cache/`. Use the original filenames. The packaging tools verify the runtime hashes.

- **Windows** requires `electron-v45.8.0-win32-x64.zip`. Download [NSIS 3.0.4.1](https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis-3.0.4.1/nsis-3.0.4.1.7z) as `.cache/nsis.7z` and extract it to `.cache/nsis/`. Run `python tools/windows.py` on Windows.
- **Mac** requires `electron-v45.8.0-darwin-arm64.zip` and `electron-v45.8.0-darwin-x64.zip`. Run `python tools/universal.py`. The script builds one universal app and checks each binary slice and framework symlink.

Builds go to `dist/v2/`. The packaging scripts use an explicit list of app files. If staging detects unexpected files, use a fresh checkout to prevent other files from entering a build.

After building on Windows, run `node tests/desktop.cjs` and `node tests/ui.cjs`. Both use temporary profiles. The UI test redirects native file pickers to temporary files.

The bundled Lucide icon subset is covered by [its license](lucide-LICENSE.txt).

## License

Savor is available under the [MIT License](LICENSE).
