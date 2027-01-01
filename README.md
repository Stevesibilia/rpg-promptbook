# RPG Promptbook

A prep tool for the game master: campaigns, adventures and one-shots go from
brainstorm to table without copy and paste. The adventure is written once, the
image and Suno prompts come out of it, the images and tracks land in their
scene, and the PDF for the table and the CueBard project are built from it.

Status: the server and the web client run locally and on the homelab
(see [docs/deploy-homelab.md](docs/deploy-homelab.md)); the desktop app for
Mac, Windows and Linux keeps every project on the computer and works offline.
See [docs/design.md](docs/design.md).

On the homelab the server connects to its database over verified TLS
(`sslmode=verify-full`, against the CloudNativePG cluster's own CA); the chart
value `cnpg.tls.verify` turns it off. See "Database connection" in the
[deploy runbook](docs/deploy-homelab.md).

The name comes from theatre: the promptbook is the stage manager's master copy
of the script, with every cue for lights and sound. Here it holds the GM's prep
and the cues that go to CueBard.

RPG Promptbook is the full name (repo, README, downloads); inside the app it
is just Promptbook.

## Run it locally

You need Docker with Compose. Copy the example settings, start the stack,
then fill an account with the sample projects:

```sh
cp .env.example .env
docker compose up -d --build
docker compose exec app node dist/cli.js seed steve
```

Open `http://localhost:8090` and sign in with `PROMPTBOOK_ADMIN_USERNAME` and
`PROMPTBOOK_ADMIN_PASSWORD` from `.env`. The first start creates that account;
`seed` refuses to run for an account that already has projects.

To open the app from other devices on the LAN, set `PUBLIC_URL` in `.env` to
this machine's LAN address, for example `http://192.168.1.20:8090`, and use
that address everywhere. The app accepts changes and sync only from that
origin.
On macOS with OrbStack, published ports listen on localhost only, so LAN
access also needs OrbStack's `docker.expose_ports_to_lan` setting or a TCP
relay from the LAN address to `127.0.0.1`.

`docker compose down` stops the stack and keeps the data; `down -v` removes it.

## Desktop app

The desktop app keeps every project of your account on the computer, syncs
them with the server in the background, and lets you edit and create projects
with no connection. Download it from the
[latest release](https://github.com/Stevesibilia/rpg-promptbook/releases/latest).
The installers are not signed, so each system warns the first time:

- **Mac** (`RPG-Promptbook-<version>-mac-arm64.dmg` for Apple silicon,
  `-mac-x64.dmg` for Intel): open the disk image and drag Promptbook to
  Applications. The first time macOS refuses to open it; go to System
  Settings → Privacy & Security, press Open Anyway next to the message about
  Promptbook, and confirm. The Mac app cannot update itself: when a new
  version is out it says so, and Download opens the release page.
- **Windows** (`RPG-Promptbook-<version>-win-x64.exe`): SmartScreen says
  "Windows protected your PC"; press More info, then Run anyway. Updates
  download by themselves and install when you restart the app.
- **Linux**: the AppImage (`-linux-x86_64.AppImage`, make it executable and
  run it) updates itself like Windows; the deb package
  (`sudo apt install ./RPG-Promptbook-<version>-linux-amd64.deb`) is told of
  new versions and you install them by hand.

Sign in once: the app opens the server's sign-in page in your browser (single
sign-on or password) and comes back by itself. After the first sync it needs
no connection for as long as you like; changes go to the server when it is
back. The projects live in `~/Library/Application Support/Promptbook` on a
Mac, `%APPDATA%\Promptbook` on Windows and `~/.config/Promptbook` on Linux
(Settings → This device shows the folder). Sign out from the sync status or
from This device: the projects stay on the computer unless you tick "Also
remove the projects from this computer". The computer shows up in Connected
apps on the web as "Promptbook desktop · <computer name>"; revoking it there
stops its sync.

The app also keeps every image and track of the board on the computer, in
the account's `files` folder inside the data folder, named by their content.
They download in the background after the first sync and the board shows
them offline. Files dropped on the board offline wait there, marked "on this
device", and upload when the server is back. This device counts them, and
signing out with removal says how many are not uploaded yet. The CueBard
export works offline from these files (see Images and music); the Markdown
folder export needs the server.

## Document templates

Every project is written on a document template: its sections, the fields of a
scene, the boxes, and how the PDF prints them. Four come with Promptbook:

- **Avventura**, for adventures and one-shots of any game: a chain of scenes,
  with revelations and a clue table.
- **Open world Not the End**, for adventures and one-shots: places to visit
  in any order (L1, L2) and challenges (S1, S2), each challenge on its own page.
- **Avventura Not the End**, for adventures and one-shots: the scenes of
  Avventura (S1, S2) and challenges (SF1, SF2), without the clue table.
- **Campagna**, for campaigns.

Built-ins are read-only: duplicate one in Settings → Document templates to make
your own. **Make default** there works on any template, built-in or yours, and
new projects of that kind start from it; you can still pick another in the New
project dialog, where System follows the template you pick until you type in it.

## Images and music

Each adventure and one-shot has a board, **Images and music** in the rail,
with five tabs:

- **Scenes:** one row per scene of the appendix "Appendice: immagini e
  musica" at the end of the prep document, with its `visual:` and `mood:`
  lines; any number of image prompts per scene (one shot each), and one
  Suno prompt (title, style, lyrics). A challenge, the second page unit a
  document template can have, has a row like a scene. A document without the appendix gets
  one from the board's **Add the appendix**.
- **General:** images and music for the whole adventure, tied to no scene:
  any number of named image prompts (an establishing shot, a cover) and
  any number of Suno prompts (a main theme, ambience, combat music), each
  with its own tracks.
- **PCs**, **NPCs** and **Handouts:** project-wide lists, each item a name
  and an image prompt. They work without the appendix.

A campaign has a board too, with four tabs: General (images and music for
the whole campaign, such as a cover and a main theme), PCs, NPCs and
Handouts. It has no Scenes tab, opens on General, and never reads an
appendix; its files find their prompt by name like an adventure's, a track
by the title of a General music prompt.

Every prompt has Copy. Claude writes them through the connector ("write the
image and music prompts for the board of …, with portraits of the PCs and
NPCs, the handouts, and general images and music"); you can add, edit or
remove any of them by hand. Each tab shows how many prompts it has and how
many still want files.

Images can be generated on the board or attached from Atelier (below). For
images and tracks made elsewhere, drop the whole Downloads batch anywhere on
the board, or use **Add files…**. Each file finds its prompt by its name,
whatever the tab:

- a Midjourney image by the prompt's first words, which Midjourney puts in
  the file name;
- a Suno track by its title, the file name Suno gives it (a second take ends
  in "(1)"), the title of a scene's music or of a General music prompt. A
  title used twice, in scenes or General, warns on both, and its tracks wait
  in the tray.

Files that match nothing wait in the Unmatched tray: assign them by hand, or
press **Match again** once their prompt or title is written. An image whose
name matches two prompts (they start with the same words) waits there too,
marked "matches 2 prompts", with those prompts first in its menu: start each
prompt differently to avoid it. Removing a prompt sends its images, or a
General music prompt its tracks, to the tray; no file is deleted. Choose one
image per prompt and one track per scene or General music prompt; the viewer
and each track's menu move or remove a file, a track to a scene or to a
General music prompt. The project's export holds `board.md` with the
prompts, and the files in `files/scenes/<scene>/<prompt number>/`,
`files/scenes/<scene>/music/`, `files/general/images/<name>/`,
`files/general/music/<title>/`, `files/pcs/<name>/`, `files/npcs/<name>/`,
`files/handouts/<name>/` and `files/unmatched/`. A campaign's `board.md`
has no Scenes part.

**Export for CueBard…**, in the board's header and in a project's Actions on
the projects screen, makes a CueBard pack, `<title>.cbpack`, that CueBard's
Import project opens as it is: one cue group per scene of the appendix, in
its order, with the scene's tracks looping, then one cue group General with
the tracks of the General music prompts (left out when it has none); the
images in the visual folders Scenes, General, PCs, NPCs and Handouts, each
scene's images linked to its first track, General images linked to none. A
campaign's pack has one cue group, General, and four visual folders, no
Scenes. Each prompt and scene, or music prompt, gives its chosen file, or
every matched file when nothing is chosen; the Unmatched tray stays out, and so does the prep's text.
Before exporting, the dialog counts what goes in and warns about each gap: a
scene or a General music prompt with no track, a prompt with no image, a
track whose length the
board did not record (read from the file at export; a track whose length
cannot be read is left out). Anything left out is listed in the pack's
`left-out.txt`. The browser downloads the pack from the server; the desktop
app builds it on the computer and saves it where you choose, offline too.

Boards made before image categories (v0.6) keep everything: each scene's
prompt and chosen image become its prompt 1, on the server, in the desktop
app offline, and through the connector.

## Editor shortcuts

On the Mac, Mod is ⌘; elsewhere it is Ctrl.

| Keys          | Action                                   |
| ------------- | ---------------------------------------- |
| Mod-1         | Toggle the outline                       |
| Mod-2         | Toggle the inspector                     |
| Mod-.         | Focus mode                               |
| Mod-/         | Syntax sheet                             |
| Mod-K         | Command palette                          |
| F8 / Shift-F8 | Next / previous problem                  |
| Alt-↑ / Alt-↓ | Move the scene focused in the outline    |
| `/`           | Insert menu, typed alone at a line start |
| Escape        | Close a dialog, leave focus mode         |

Browsers keep Mod-1 and Mod-2 for switching tabs: there, use the top bar's
buttons or the palette.

## Hiding problems

Checks are guidelines: a problem you have decided to live with can be hidden.
Hover its underline and choose **Dismiss** (for good) or **Snooze a week**,
or use the **⋯** on its row in the inspector's Checks, which also snoozes for
a day. A hidden problem leaves the editor, the Checks list, the outline
badges and the status bar's counts; **n hidden** in the status bar opens the
**Hidden** list under Checks, where **Restore** brings one back and
**Restore all** brings them all. Each hide and restore has an **Undo** in its
toast. A snoozed problem comes back by itself when its snooze ends, and
rewriting the line a problem is on brings it back too.

Hidden problems are stored in the project, so every device sees the same
ones. The projects list leaves them out of its counts; when a snooze ends, the
list counts the problem again once the project is next edited or opened.

## gdrarchive link

A project can link to its campaign in
[gdrarchive](https://gdrarchive.siberio.eu), where play is logged. Select it in
the projects list and choose **Link to gdrarchive…** in the panel: paste the
campaign's address (`https://gdrarchive.siberio.eu/campaigns/<id>`; any other
address is refused) and, if you like, a short label. **Change…** edits it or
**Remove link** takes it away. An adventure or a one-shot in a campaign, with
no link of its own, shows the campaign's, marked **from campaign …**; **Set
its own…** gives it one of its own. The link also shows, read-only, in the top
bar of every view of the project, and opens in a new tab (in the system
browser in the desktop app). Promptbook never calls gdrarchive. The
connector's `get_project` returns the link, marked `inherited` when it comes
from the campaign, and an export's `project.json` holds the project's own.

## Choosing a licence

The front matter's `licenza` takes an SPDX id or free text. To pick one with
a short explanation, run **Choose licence…** from the palette, or press
**Choose…** at the end of the `licenza:` line while the front matter is open.
The pane lists CC0, the six Creative Commons 4.0 licences and All rights
reserved (written `Tutti i diritti riservati`), each with what it lets others
do and a link to its full text. A pick rewrites the `licenza:` line, or adds
one after `copyright:`, in one undo step. In **Settings → Author and
licence**, **Choose…** beside the Licence field sets the default copied into
new projects. Free text still works: type anything in the field or the front
matter. The pane is a help, not legal advice.

## Claude connector

Promptbook is its own connector for Claude on the web and Claude Desktop. In
a brainstorm, Claude reads and writes your projects: the prep document one
section at a time, the to-do list, the inspiration items, research notes, the
brainstorm log, and the board's prompts (`get_board`; `add_image_prompt`,
`update_image_prompt` and `remove_image_prompt` for the image prompts of every
category, General included; `set_scene_prompts` for a scene's music and first
image prompt, one scene at a time; `add_music_prompt`, `update_music_prompt`
and `remove_music_prompt` for the General music prompts). These work on a
campaign's board too; there `set_scene_prompts` and a `scene` image prompt
answer `not_an_adventure`, since a campaign has no scenes. A new chat about
a project starts by reading its brainstorm log. `add_brainstorm_entry` takes an
optional date, for a note copied from elsewhere, and `update_brainstorm_entry`
corrects an entry Claude wrote, never one of yours. `trash_project` moves a
project to the bin when you ask; restoring it or emptying the bin stays yours,
in the app.

Claude can also put images on the board. `generate_image` generates 1 to 4
images on an image prompt through the provider you chose in **Settings →
Image generation**, exactly as the board's Generate button does, and spends
your money the same way; it uses your saved model and count unless Claude
names others, and waits up to 50 seconds for the images. `get_board` says
which prompts are still generating and why the last generation failed.
`attach_atelier_image` puts an image already in your Atelier on an image
prompt by its id: Promptbook downloads the original with the Atelier token
saved in Settings, so it needs that token and costs nothing. The viewer shows
such an image as **From · Atelier**, with a link to it in Atelier.

To connect Claude:

1. In claude.ai open **Settings → Connectors → Add custom connector**.
2. Paste the connector URL, `<PUBLIC_URL>/api/mcp`, for example
   `https://promptbook.siberio.eu/api/mcp`. Settings → Connected apps shows it
   with a Copy button.
3. Sign in to Promptbook the usual way (single sign-on, or your password) and
   press **Allow** on the page that opens.

The page asks which access to give:

- **Read your projects:** Claude reads everything and changes nothing.
- **Read and edit your projects:** Claude also creates projects, edits the
  prep document and adds to-do items, inspiration items, research notes and
  log entries, corrects its own log entries, moves a project to the bin,
  writes the board's prompts, generates or attaches board
  images, and changes your document templates. It never ticks a to-do item, fills a
  project's seed only when it has none and never changes one, and
  apart from the bin, deletes nothing except an image prompt with `remove_image_prompt`, whose
  images move to the Unmatched tray, a General music prompt with
  `remove_music_prompt`, whose tracks move there too, and a template no
  project uses with `delete_template`.

Settings → Connected apps lists every app you allowed, with its access and
when it was last used. **Revoke** cuts it off at once; to use it again,
connect it from claude.ai.

Claude edits one section, scene, challenge, sheet or pregenerated character at a time, and only the text it has
read: whole with `replace_section`, or one passage with `edit_section`.
`replace_sections` writes up to 20 of them in one call, all or none, and
`move_section` moves a section before or after another; one out of the
template's order is reported, not refused. `update_project` changes the title,
the status and the front matter's fields. Checks never refuse an edit: Claude gets the document's errors and
warnings before and after it, and the problems in the text it wrote. Problems
you have hidden are left out of those counts and listed marked as dismissed
or snoozed, so Claude leaves them alone unless you ask.

Before every edit the server saves a snapshot of the document, kept 30 days.
The Document view then shows a banner: **Compare** opens the change in
History, and **Undo** puts back what Claude replaced while that part is
unchanged. An edit of several sections, a move or a change of the project's
details has no Undo: restore its snapshot from History.

History also keeps the snapshots you save by hand, until you delete them, and
restores any snapshot. A restore first saves the current text. Claude lists and
restores snapshots too, with `list_snapshots` and `restore_snapshot`.

Claude reads document templates with `list_templates` and `get_template`,
copies one with `duplicate_template`, and changes one of yours with
`patch_template` (single entries, rows named by uid or name, all or none) or
by sending `save_template_version` the whole template. Both take the version
it read: a save
from an older version is refused, as in two tabs, and the rows the app needs
(sections and fields with a role, the front matter keys it reads) stay, the
server refuses a version without them. The version's note starts with «via»
and the app's name. Built-ins stay read-only. `create_project` takes a
template, and `update_project_template` moves a project to its template's
latest version as the update dialog does, with a snapshot first. The app
reads your templates again when you come back to its window, so a version
Claude saved shows at once.

## Development

Development needs Node 26 and a Postgres. Run the server and Vite side by
side:

```sh
npm ci
DATABASE_URL=postgres://… PUBLIC_URL=http://localhost:5173 \
  PROMPTBOOK_ADMIN_USERNAME=steve PROMPTBOOK_ADMIN_PASSWORD=… \
  npm run dev -w promptbook-server
npm run dev -w promptbook-web
```

Vite serves the web client on `http://localhost:5173` and passes `/api` and
`/sync` to the server on port 3000. `PUBLIC_URL` must be Vite's address, or
the server refuses the changes. `npm run cli -w promptbook-server -- seed steve`
adds the sample projects.

The desktop app runs the web client's build in Electron. Build both, then
start it against a server:

```sh
npm run build -w promptbook-web
npm run build -w promptbook-desktop
PROMPTBOOK_SERVER=http://localhost:8090 npm start -w promptbook-desktop
```

`PROMPTBOOK_USER_DATA` points it at another data folder. `npx electron-builder
--dir` in `packages/desktop` packages it for this computer into
`packages/desktop/release`; release tags build every installer on GitHub
Actions (`.github/workflows/desktop.yml`).

## Tests

```sh
npm run typecheck
npm test
npm run e2e
```

`npm test` runs every package's tests. The server's database tests run only
with `TEST_DATABASE_URL` set to a Postgres database whose name ends in
`_test`, which they recreate on every run.

`npm run e2e` builds and starts its own stack on port 8091 (`E2E_PORT`), runs
the Playwright tests and removes the stack with its data. Set `KEEP_STACK=1`
to keep it. Install the browser once with `npx playwright install chromium`.
The `desktop` project drives the desktop app from its build, so build the web
client and the desktop app first (see Development); on Linux without a
display run it under `xvfb-run`.
