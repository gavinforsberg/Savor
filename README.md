# Savor

Savor is an offline recipe book for Windows 11 and macOS. Paste a recipe from your notes or a website, review the ingredients and steps, and save it to your own cookbook. No account or server is required.

**[Download Savor 2.0.0 for Mac](https://github.com/gavinforsberg/Savor/releases/download/v2.0.0/Savor-Mac-Universal.zip)** · macOS 13 or later · Apple silicon and Intel

Open the ZIP in Finder, drag **Savor.app** to **Applications**, then open it from there. The app is not notarized, so macOS may warn or block launch.

Cloning the repository gives you the source files. For the desktop app, use the download above. To run your clone with Node.js, see [Development](#development).

## Getting started

A new library starts empty. Choose **Paste recipe** to review copied text or **New recipe** for a blank form. Put each ingredient and direction on its own line. A web address on a separate line is saved as a reference. Savor doesn't fetch webpages.

- **Find a recipe.** Press `/` to search by title or ingredient. Use the arrow beside **All recipes** to filter by category. Use the heart to save a favorite.
- **Plan a shopping trip.** Check off ingredients you already have. Choose **Add to shopping list** to review the rest.
- **Cook.** Select **Cook mode** to see one step at a time. Use the arrow keys to navigate and Escape to return. Recipe checkmarks reset when you leave a recipe. Shopping items stay until removed.

## Install a desktop build

| System | Package | Installation |
| --- | --- | --- |
| Windows 11 x64 | `Savor-Windows-x64-Setup.exe` | Run Setup, then open Savor from Start. |
| macOS 13+ on Apple silicon or Intel | [Savor-Mac-Universal.zip](https://github.com/gavinforsberg/Savor/releases/download/v2.0.0/Savor-Mac-Universal.zip) | Extract in Finder and copy Savor.app to Applications. |

The desktop builds are unsigned by a distribution publisher and the Mac app is not notarized. Your operating system may warn or block launch.

## Privacy, transfers and recovery

Recipes, photos, favorites and shopping lists stay in a local SQLite database. There is no automatic sync. Choose **File → Show data folder** to find `savor.sqlite3` and the `Backups` directory.

- Windows uses `%LOCALAPPDATA%\app.savor.cookbook`.
- macOS uses `~/Library/Application Support/app.savor.cookbook`.

Existing libraries are preserved. If a previous desktop edition saved `cookbook.json` in its original location, Savor imports it once on first launch and leaves the original untouched.

Use **File → Export backup** to transfer a copy between devices. On the destination, choose **File → Import cookbook**. **Merge** keeps existing items and adds new or changed recipes. **Replace** requires a second confirmation and restores the whole file. Export a backup first if you want to keep the existing library.

Up to seven daily recovery copies are retained. Savor writes a copy on the first save of the day and refreshes it when you close the app normally. Choose **File → Import recovery copy** to recover one. The database and JSON backups are unencrypted and may include deleted recipes. Keep exports outside your source checkout. The [example backup](examples/empty-cookbook.json) contains no recipes or shopping items.

## Development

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
