# connector Specification

## Purpose

The Claude connector: an MCP endpoint with section-scoped tools, the OAuth authorization server that lets Claude sign in as the user, the consent page and Connected apps.

## Requirements

### Requirement: Authorization server metadata

The server SHALL publish OAuth protected resource metadata at
`/.well-known/oauth-protected-resource/api/mcp` and
`/.well-known/oauth-protected-resource`, naming the resource
`<PUBLIC_URL origin>/api/mcp`, its authorization server and the scopes `read`
and `read_write`; and authorization server metadata at
`/.well-known/oauth-authorization-server` with the issuer (the `PUBLIC_URL`
origin), the authorization endpoint `/authorize`, the token, registration
and revocation endpoints under `/api/oauth/`, the code response type, the
authorization code and refresh token grants, S256 only, public clients only,
and support for client ID metadata documents. Both SHALL be readable from any
origin without credentials and SHALL name the configured origin whatever the
request's host.

#### Scenario: Discovery from the endpoint

- **WHEN** a client posts to `/api/mcp` without a token
- **THEN** it gets 401 with a `WWW-Authenticate` header whose
  `resource_metadata` is the protected resource metadata URL, and that
  document names the authorization server whose metadata lists the
  endpoints

### Requirement: Client identification

The server SHALL accept clients registered dynamically (RFC 7591) at
`POST /api/oauth/register` with a name of 1 to 200 characters, at least one
redirect URI and no client secret, and clients identified by an `https:`
client ID metadata document, fetched only from public addresses, without
redirects, at most 64 KB within 5 seconds, whose `client_id` equals its URL,
cached for at most an hour. Redirect URIs SHALL be `https:`, or `http:` on a
loopback host, and SHALL match a registered one exactly, the port of a
loopback URI excepted. Registration SHALL be limited to 30 per address per
15 minutes. Registered clients never approved SHALL be removed after 24
hours.

#### Scenario: Metadata document on a private address

- **WHEN** an authorization request names a client ID URL whose host resolves
  to `10.0.0.5`
- **THEN** the request is refused as an invalid client and nothing is
  fetched from that address

#### Scenario: Registration throttled

- **WHEN** one address registers a 31st client within 15 minutes
- **THEN** the server answers 429 and stores nothing

### Requirement: Consent through the app's sign-in

The authorization endpoint SHALL be the web page `/authorize`, shown only to
a signed-in user; a signed-out user SHALL sign in the usual way, through
single sign-on when it is configured, and come back to the same request. The
page SHALL follow the Authorize view of
[docs/mockups/connector.html](../../../docs/mockups/connector.html):
the client's name, where the request comes from, the signed-in account with
Not you?, a choice between Read your projects and Read and edit your
projects (the widest requested chosen first), Deny and Allow. The request
SHALL be validated before the page shows it: code response type, an S256
challenge, the MCP resource (or, for the first-party client, the app
resource), known scopes, a known client and one of its redirect URIs; an
invalid request SHALL show an error and SHALL NOT redirect. Allow SHALL
record a grant for the signed-in user at the chosen scope, which may not be
wider than requested, and send the browser to the redirect URI with a
single-use code, the state and the issuer. Deny SHALL send it back with
`access_denied` and record nothing. Approving SHALL be refused from another
origin. For the first-party client the page SHALL NOT ask: it SHALL show
«Signing in Promptbook on this computer…», record the grant with the scope
`app` and the device name, and redirect at once.

#### Scenario: Signed out, then consent

- **WHEN** a signed-out user opens a valid `/authorize` request with single
  sign-on configured and signs in through Authentik
- **THEN** the consent page for that same request shows the Authentik
  account

#### Scenario: Wrong resource

- **WHEN** a request names a resource other than `<PUBLIC_URL>/api/mcp`, and
  the client is not the first-party client
- **THEN** the page shows the error and the browser is not redirected

#### Scenario: Read only chosen

- **WHEN** Claude asks for `read read_write` and the user chooses Read your
  projects and presses Allow
- **THEN** the grant has the scope `read`, and the tokens from its code can
  read and cannot write

#### Scenario: Desktop app signs in

- **WHEN** a signed-in browser opens an authorization request from
  `promptbook-desktop` for the app resource with the device name «studio-mac»
- **THEN** the page shows Signing in Promptbook on this computer…, a grant
  with the scope `app` and the device name «studio-mac» is recorded, and the
  browser goes to the loopback redirect URI with a code, without a click

### Requirement: Tokens

The token endpoint SHALL accept only form-encoded requests and SHALL exchange
a code once, within 10 minutes, for the same client, redirect URI and
resource, with a matching PKCE verifier. Access tokens SHALL last one hour and
refresh tokens 30 days; every refresh SHALL rotate the refresh token, and a
refresh token used twice SHALL revoke the whole grant. Codes and tokens SHALL
be random, prefixed `pb_ac_`, `pb_at_` and `pb_rt_`, and stored only as
SHA-256 digests. Revoking either token (RFC 7009) SHALL revoke the grant.
Responses SHALL not be cached.

#### Scenario: Refresh token reused

- **WHEN** a refresh token is exchanged, then the same token is presented
  again
- **THEN** the second request is refused and every token of that grant stops
  working

#### Scenario: Code spent

- **WHEN** a code is exchanged a second time
- **THEN** the request is refused with `invalid_grant`

### Requirement: Connected apps

Settings SHALL have a Connected apps section listing the user's grants with
the app's name and site, the access (Read only, or Read and edit), when it was
approved and last used, and Revoke, which after a confirm deletes the grant
so its tokens stop working at once. A grant of the first-party desktop client
SHALL show as «Promptbook desktop · <device name>» with the access «Desktop
app», and revoking it SHALL also close its sync connections. The section
SHALL show how to connect Claude: the connector URL `<PUBLIC_URL>/api/mcp`
with Copy, and the steps Settings → Connectors → Add custom connector, paste
the URL, sign in and Allow. A user SHALL see and revoke only their own
grants.

#### Scenario: Revoked app stops

- **WHEN** the user revokes Claude in Connected apps
- **THEN** Claude's next MCP call gets 401

#### Scenario: Lost computer revoked

- **WHEN** the user revokes «Promptbook desktop · studio-mac» while that
  computer is syncing
- **THEN** its sync connection closes, its next request gets 401, and it
  shows Sign in to sync

### Requirement: MCP endpoint

`POST /api/mcp` SHALL serve the Model Context Protocol over Streamable HTTP,
stateless, with JSON responses, using `@modelcontextprotocol/server` and
`@modelcontextprotocol/node` 2.0.0. It SHALL accept only a bearer access
token issued for this resource and SHALL ignore cookies; it SHALL answer 421
to a Host header other than `PUBLIC_URL`'s host, 405 to other methods, and
accept bodies up to 1 MB. It SHALL be callable from any origin without
credentials. Tools SHALL act as the user who approved the grant, on that
user's projects only, never on a project in the bin. Tools that change data
SHALL require the `read_write` scope and SHALL answer an insufficient scope
error naming it otherwise. Errors SHALL come back as tool errors with a code
and a message a model can act on, never a stack trace.

#### Scenario: Cookie is not a credential

- **WHEN** a request to `/api/mcp` carries the user's session cookie and no
  bearer token
- **THEN** it gets the same 401 as a request with nothing

#### Scenario: Read scope cannot write

- **WHEN** a client with a `read` grant calls `add_todo`
- **THEN** the call fails with `insufficient_scope` and the to-do list is
  unchanged

### Requirement: Tools

The endpoint SHALL offer the tools this specification names, with input
schemas, descriptions and annotations. No tool SHALL change a seed that
has text, tick or remove to-do items, or delete anything for good, except
`remove_image_prompt`, which removes an image prompt and never a file,
`remove_music_prompt`, which removes a General music prompt and never a
file, and `delete_template`, which deletes a document template no project
uses. The descriptions SHALL tell Claude to read a project's brainstorm log
first in a new chat. Everything a tool writes SHALL be marked as Claude's
where the data has an author, and SHALL reach the project's open editors
without a reload.

#### Scenario: Brainstorm entry saved

- **WHEN** Claude calls `add_brainstorm_entry` with a title, two ideas, a
  rejected idea with why and an open question
- **THEN** the project's brainstorm log has that entry first, via Claude,
  dated now

#### Scenario: Project created

- **WHEN** Claude calls `create_project` with the title «La fiera di
  Randazzo» and the category one-shot
- **THEN** a draft one-shot exists with the user's one-shot skeleton and
  to-do template and no seed

#### Scenario: Project created with a seed

- **WHEN** Claude calls `create_project` with a seed
- **THEN** the project's Inspiration view shows that text as its seed, with
  one version dated now

#### Scenario: Board tools listed

- **WHEN** a client lists the endpoint's tools
- **THEN** the list holds `get_board` as a read tool, `set_scene_prompts`,
  `add_image_prompt`, `update_image_prompt`, `add_music_prompt`,
  `update_music_prompt`, `generate_image` and `attach_atelier_image` as write
  tools, and `remove_image_prompt` and `remove_music_prompt` as destructive
  write tools

### Requirement: Section-scoped edits

`read_document` SHALL return the whole prep document, or one target's text,
with the SHA-256 of that text. A target SHALL be a template section's name,
a scene id such as `S3`, a sheet's name, the pregenerated characters block's
name as the template names it (`Pregenerati`), or a pregenerated character's
name, compared case and accent insensitive; for a campaign, a `##` or `###`
heading's text. `replace_section` SHALL replace one target's text, heading
included, only when the hash sent equals the hash of the target's current
text, and only when the new text starts with a heading of the same level
(for a scene, the same id). Problems found by the checks SHALL never refuse
an edit: for an adventure or a one-shot, the result SHALL report the
document's errors and warnings before and after the edit and the problems in
the edited text, as information. For a campaign no check SHALL run.
`add_scene` SHALL append a scene with the next id at the end of the «Scene»
section, reported the same way. Every change to the prep document by a tool
SHALL first store a snapshot of the text it replaces, and SHALL apply as a
Yjs change to the live document so open editors see it at once.

#### Scenario: Section changed since read

- **WHEN** Claude reads S3, the user then types in S3, and Claude calls
  `replace_section` with the hash it read
- **THEN** the call fails with `changed_since_read` and the text is the
  user's

#### Scenario: Edit adding an error is written and reported

- **WHEN** Claude replaces S3 with text that has no read-aloud callout
- **THEN** the edit is written, and the result lists the new error and the
  error counts before and after

#### Scenario: Scene added before its appendix row

- **WHEN** Claude adds a scene with `add_scene` while the appendix has no row
  for it, then adds the row with `replace_section`
- **THEN** both edits are written, the first result reports the missing
  row, and the second reports it gone

#### Scenario: Edit seen live

- **WHEN** the project is open in the editor and Claude replaces S3 with a
  valid text and the right hash
- **THEN** the editor shows the new S3 without a reload, and History lists a
  Claude snapshot holding the text from before the edit

#### Scenario: Unknown target

- **WHEN** Claude reads the target «S9» in a document with five scenes
- **THEN** the call fails with `unknown_target` and lists the valid targets

#### Scenario: One pregenerated character replaced

- **WHEN** Claude calls `get_outline`, then replaces the target «Ada Rossi»
  with a text starting `#### Ada Rossi` and the hash it read
- **THEN** `get_outline` listed «Pregenerati» (`pregenerated`) and «Ada
  Rossi» (`character`), and only Ada's text changed

#### Scenario: Characters added through the block

- **WHEN** Claude replaces the target «Ada Rossi» with a text that adds a
  second `####` heading
- **THEN** the call fails with `invalid_markdown`, and replacing the target
  «Pregenerati» with the new character added is written

### Requirement: First-party desktop client

The server SHALL hold one first-party client, `promptbook-desktop` («Promptbook
desktop»), a public client with the redirect URI
`http://127.0.0.1/callback` (any port), created by a migration and never
removed by the sweep of unused clients. Besides the MCP resource, the server
SHALL issue tokens for an app resource, `<PUBLIC_URL origin>/api`, with the
scope `app`, to first-party clients only; a first-party client SHALL get
only that resource and scope. App tokens SHALL be accepted on REST and on
`/sync` and refused at `/api/mcp`; MCP tokens SHALL be refused on REST and on
`/sync`. An authorization request from the first-party client SHALL carry a
device name of 1 to 80 characters, stored with the grant. Token lifetimes,
rotation and revocation SHALL be the ones of the Tokens requirement.

#### Scenario: Seeded client survives the sweep

- **WHEN** the sweep of unused clients runs on a server where nobody ever
  signed in with the desktop app
- **THEN** `promptbook-desktop` is still registered

#### Scenario: App token at the MCP endpoint

- **WHEN** a client calls `/api/mcp` with an app access token
- **THEN** it gets 401 with the `WWW-Authenticate` challenge

#### Scenario: Another client asks for the app resource

- **WHEN** a dynamically registered client asks for the resource
  `<PUBLIC_URL>/api`
- **THEN** the authorization request is refused and nothing is issued

### Requirement: Board tools

`get_board` SHALL answer, for an adventure, a one-shot or a campaign, one
entry per appendix row with the scene id, title, `visual:` and `mood:`
lines, its image prompts in order and its music (title, style, lyrics, who
wrote it and when, status and track count); the General image prompts, the
PCs, the NPCs and the handouts; the General music prompts, each with its
id, title, style, lyrics, who wrote it and when, status, track count and
chosen track; the scene prompts whose scene has no appendix row; the number
of unmatched files; and the duplicate music titles across scenes and
General. Each image prompt SHALL carry its id, category, scene id or name,
number, text, who wrote it and when, status, image count, chosen file,
whether images are being generated for it and the error of its last
generation, if it ended with one. A campaign has no appendix: its scenes
and its scene prompts outside the appendix SHALL be empty. On a project not
yet converted from a single prompt per scene it SHALL answer the converted
board without writing anything.

#### Scenario: Board read

- **WHEN** Claude calls `get_board` on «L'Ancora di Sabaoth», whose S3 has
  two image prompts, the first with four images, none chosen
- **THEN** S3 lists both prompts with their ids, the first with its author
  and date, status received and 4 files

#### Scenario: General music read

- **WHEN** Claude calls `get_board` on a project with the General music
  prompt «Tema di Sabaoth», which has two tracks and the second chosen
- **THEN** the General music lists it with its id, status chosen and 2
  tracks

#### Scenario: Campaign

- **WHEN** Claude calls `get_board` on the campaign «Kulthos», which has the
  General image «Copertina della campagna» and the NPC «Padre Anselmo»
- **THEN** the tool answers its board with no scenes, the General image and
  the NPC with their ids

#### Scenario: A generation in progress

- **WHEN** Claude calls `get_board` while images are being generated on S3's
  first prompt
- **THEN** that prompt reads `generating` true, and after the job ends it
  reads false with one more file or with `generationError` set

### Requirement: Writing a scene's prompts

`set_scene_prompts` SHALL need edit access and take a project id, a scene id,
and an image prompt, a music title, style and lyrics, or both. The image
prompt SHALL replace the text of the scene's first image prompt, creating it
when the scene has none. It SHALL refuse a campaign (`not_an_adventure`),
a scene id with no appendix row (`unknown_scene`) and texts over the
limits, and nothing else: problems in the document SHALL NOT refuse it. It
SHALL overwrite the fields it is given, marked as Claude's and dated now,
and SHALL store no snapshot: prompts are not versioned.

#### Scenario: Prompts written

- **WHEN** Claude calls `set_scene_prompts` for S2 with an image prompt and a
  music title, style and lyrics
- **THEN** the board's S2 row shows prompt 1 and the music prompt «by Claude
  · just now» without a reload, and History lists no new snapshot

#### Scenario: Only the image

- **WHEN** Claude calls `set_scene_prompts` for S3 with an image prompt only,
  and S3 has two image prompts
- **THEN** S3's prompt 1 is replaced, its prompt 2 and its music prompt are
  unchanged

#### Scenario: Scene not in the appendix

- **WHEN** Claude calls `set_scene_prompts` for S9, which has no appendix row
- **THEN** the tool answers `unknown_scene` and nothing is written

#### Scenario: Document with errors

- **WHEN** the document has two errors and Claude calls `set_scene_prompts`
  for S1
- **THEN** the prompts are written

#### Scenario: Duplicate title

- **WHEN** Claude sets the music title «Ordini del Re» on S4 while S3 has it
- **THEN** the prompts are written and the answer carries a warning naming S3

#### Scenario: Scene prompts on a campaign

- **WHEN** Claude calls `set_scene_prompts` on a campaign
- **THEN** the tool answers `not_an_adventure`, saying a campaign has no
  scenes and naming the General, PC, NPC and handout categories and
  `add_music_prompt`, and nothing is written

### Requirement: Board tool descriptions

The board tools' descriptions SHALL give the shared core of the image prompt
rules (English, most important first, concrete words, no quality tokens, one
idea per prompt) and SHALL say that the rest of the rules is read
from `get_board`'s `imageRules`, the same for every account. They SHALL
give the Suno rules: prompts in English with 4 to 7 style descriptors,
lyrics of meta tags ending `[End]`, instrumental unless asked; and a music
title unique in the project, scenes and General together, since it becomes
the download's filename that matches the track. The server instructions
SHALL name the five image categories, the General music prompts and the
tools that write them, say that image prompts follow the rules in
`imageRules`, and say that a campaign's board has no scenes: General, PCs,
NPCs and Handouts, and General music for the whole campaign.

#### Scenario: Rules in the description

- **WHEN** a client reads `add_image_prompt`'s description
- **THEN** it names `imageRules` and `get_board`, and no `--v`, and does not name
  Midjourney

#### Scenario: Music rules

- **WHEN** a client reads `set_scene_prompts`' or `add_music_prompt`'s
  description
- **THEN** it names `[End]` and that the title must be unique in the project

#### Scenario: Campaigns in the instructions

- **WHEN** a client reads the server instructions
- **THEN** they say that a campaign's board has no scenes and holds General,
  PCs, NPCs and Handouts and General music

### Requirement: Adding an image prompt

`add_image_prompt` SHALL need edit access, count as a write and store no
snapshot. It SHALL take a category (`scene`, `general`, `pc`, `npc` or
`handout`), a scene id for a scene prompt or a name for the others, and the
prompt, and append it to its scene or category, marked as Claude's and
dated now. It SHALL refuse the category `scene` on a campaign
(`not_an_adventure`) and a scene id with no appendix row (`unknown_scene`).
For every account, a prompt with flags other than `--ar` SHALL be written
with a warning that they are left out of what is sent. A prompt whose first
words are another prompt's SHALL be written with no warning.

#### Scenario: NPC added

- **WHEN** Claude calls `add_image_prompt` with the category `npc`, the name
  «Padre Anselmo» and a prompt
- **THEN** the board's NPCs tab shows his card «by Claude · just now» without
  a reload, and the answer holds the new prompt's id

#### Scenario: General image added

- **WHEN** Claude calls `add_image_prompt` with the category `general`, the
  name «Copertina» and a prompt
- **THEN** the board's General tab shows its card «by Claude · just now»

#### Scenario: General image on a campaign

- **WHEN** Claude calls `add_image_prompt` on the campaign «Kulthos» with
  the category `general`, the name «Copertina della campagna» and a prompt
- **THEN** the campaign's board shows its card on General «by Claude · just
  now» without a reload

#### Scenario: Scene prompt on a campaign

- **WHEN** Claude calls `add_image_prompt` on a campaign with the category
  `scene`
- **THEN** the tool answers `not_an_adventure` and nothing is written

#### Scenario: Second shot of a scene

- **WHEN** Claude calls `add_image_prompt` with the category `scene`, the
  scene S1, which has one prompt, and a prompt
- **THEN** S1 shows Prompt 1 and Prompt 2

#### Scenario: Same first words

- **WHEN** Claude adds the NPC Za' Nina with a prompt
  starting «portrait of an old Sicilian fisherwoman singing» while S4's
  prompt 2 starts the same
- **THEN** the prompt is written and the answer holds no warning

#### Scenario: Flags other than --ar

- **WHEN** an account, with or without a key saved, adds a prompt ending
  `--ar 2:3 --v 8.1`
- **THEN** the prompt is written and the answer warns «Flags other than --ar
  are left out of what is sent: --v 8.1. Say it in words instead.»

### Requirement: Changing or removing an image prompt

`update_image_prompt` and `remove_image_prompt` SHALL need edit access, count
as writes and store no snapshot. `update_image_prompt` SHALL take a prompt id
and a new text, a new name (not for a scene prompt), or both, and a new text
with flags other than `--ar` SHALL be written with the warning of
`add_image_prompt`, for every account.
`remove_image_prompt` SHALL take a prompt id, remove the prompt and send its
images to the Unmatched tray, deleting no file. An id that names no prompt
SHALL answer `unknown_prompt`.

#### Scenario: Prompt removed

- **WHEN** Claude calls `remove_image_prompt` on S1's prompt 2, which has four
  images
- **THEN** S1 keeps its other prompts, the four images wait in Unmatched, and
  the answer says 4 images moved to Unmatched

#### Scenario: New text with flags

- **WHEN** an account with no key saved changes a prompt's text to one ending
  `--ar 2:3 --v 8.1`
- **THEN** the text is written and the answer warns «Flags other than --ar are
  left out of what is sent: --v 8.1. Say it in words instead.»

#### Scenario: Read scope

- **WHEN** a client with a `read` grant calls `remove_image_prompt`
- **THEN** the call fails with `insufficient_scope` and the prompt stays

### Requirement: Hidden problems left out of counts

The connector SHALL leave the problems the user has hidden out of every
error and warning count it reports: `get_outline`'s counts, the counts of
`list_projects` and `get_project`, and the counts before and after an edit
in the results of `replace_section` and `add_scene`. No tool SHALL hide or
restore a problem.

#### Scenario: Outline counts

- **WHEN** Claude calls `get_outline` on a project with one error in S2,
  dismissed
- **THEN** S2 counts no error and the document's error count leaves it out

### Requirement: Hidden problems marked in edit results

The results of `replace_section` and `add_scene` SHALL still list a hidden
problem of the edited text, marked `hidden` with `dismissed` or `snoozed`,
and for a snoozed one `until`, the time its snooze ends. The descriptions of
`get_outline`, `replace_section` and `add_scene` SHALL say that hidden
problems are left out of the counts and listed marked, and that Claude
leaves them alone unless the user asks.

#### Scenario: Hidden problem in an edit result

- **WHEN** the user has dismissed S3's missing «Reazioni» warning and Claude
  replaces S3 keeping it without «Reazioni»
- **THEN** the result lists that warning marked `hidden: "dismissed"`, and
  its warning counts before and after leave it out

#### Scenario: Snoozed problem marked with its end

- **WHEN** a problem of S3 is snoozed until 28 Oct and Claude replaces S3
  keeping it
- **THEN** the result lists it marked `hidden: "snoozed"` with `until` on 28
  Oct

### Requirement: gdrarchive link in get_project

`get_project` SHALL return the project's gdrarchive link as `gdrarchive`,
with its address, its label and `inherited`, true when it comes from the
project's campaign, or null when there is none. No tool SHALL write the
link, and `list_projects` SHALL NOT return it.

#### Scenario: Inherited link returned

- **WHEN** Claude calls `get_project` on «L'Ancora di Sabaoth», in Kulthos,
  with no link of its own
- **THEN** the result's `gdrarchive` holds Kulthos's address and label with
  `inherited: true`

#### Scenario: No link

- **WHEN** Claude calls `get_project` on a stand-alone project with no link
- **THEN** the result's `gdrarchive` is null

### Requirement: Template tools

The connector SHALL let Claude read the built-in and the account's document
templates (`list_templates`, `get_template`), copy one
(`duplicate_template`), save a new version of one of the account's
(`save_template_version`) and delete one no project uses
(`delete_template`). Built-ins SHALL stay read-only. `list_templates`
SHALL list each built-in once, at its latest version, with all its
versions; `get_template` and `duplicate_template` SHALL take a built-in's
version, its latest when none is given. `delete_template` SHALL
be refused with `template_in_use` while any project of the account, in the
bin included, uses any version of it. `create_project` SHALL accept an
optional template, its latest version when none is given, and SHALL refuse
one of another kind with `template_unknown`. `get_project` SHALL name the
project's template, its version and the template's latest version. The
description of `save_template_version` SHALL say which PDF options each
kind of template accepts: in campaign templates `print` and `newPage` on
any section but the appendix, never `sideColumn`.

#### Scenario: Templates listed

- **WHEN** Claude calls `list_templates` for an account with «Avventura
  Kulthos» at v3, its default for adventures
- **THEN** the answer holds «Avventura» and «Campagna» as built-ins and
  «Avventura Kulthos» with version 3, marked default, with its three
  versions and their notes

#### Scenario: Built-in is read-only

- **WHEN** Claude calls `save_template_version` with the id `avventura`
- **THEN** the call fails with `not_found`, and `duplicate_template` from
  `avventura` gives an editable copy at version 1

#### Scenario: Template in use

- **WHEN** Claude calls `delete_template` on a template one project in the
  bin uses
- **THEN** the call fails with `template_in_use` and the template keeps
  every version

#### Scenario: Project from a template

- **WHEN** Claude calls `create_project` with the category adventure and the
  template «Avventura Kulthos» without a version
- **THEN** the project uses the template's latest version, and
  `get_project` names it

#### Scenario: A built-in in two versions

- **WHEN** Claude calls `list_templates`, then `get_template` for `campagna`
  with and without `version: 1`, then `create_project` with the category
  campaign and the template `campagna` without a version
- **THEN** «Campagna» is listed once at version 2 with versions 1 and 2,
  `get_template` answers v1 and v2, and the project uses `campagna@2`

### Requirement: Saving a template version through the connector

`save_template_version` SHALL take the template's whole body and the
version it was read at, and SHALL save it as the next version. A base
version that is no longer the latest SHALL be refused with
`template_version_conflict`; a body equal to the base version SHALL be
refused with `no_changes`; a body that breaks a locked row SHALL be refused
with `invalid_template`, naming every row. Rows Claude adds SHALL get a uid.
The stored note SHALL begin with «via » and the connected app's name. The
answer SHALL list the changes since the base version.

#### Scenario: Claude adds a section

- **WHEN** Claude reads «Avventura Kulthos» v2 and saves it with the section
  «Atmosfera» added and the note «mood section», connected as «Claude»
- **THEN** v3 exists with the note «via Claude: mood section», «Atmosfera»
  has a uid, the answer lists «Atmosfera» as added, and projects on v2 stay
  on v2

#### Scenario: Locked section removed

- **WHEN** Claude saves a body without the section that has the role
  `scenes`
- **THEN** the call fails with `invalid_template` naming that section, and
  no version is saved

#### Scenario: Stale base version

- **WHEN** Claude saves with base version 2 after the app saved v3
- **THEN** the call fails with `template_version_conflict`

### Requirement: Updating a project's template through the connector

`update_project_template` SHALL move a project to the latest version of its
template, as the app's update dialog does: optionally adding an empty
heading for each new section and renaming headings and field labels the new
version renames. It SHALL snapshot the document first when it changes the
text, as Claude's, and SHALL change the text and the recorded version in one
transaction. A project already on the latest version, or on a built-in,
SHALL be refused with `template_up_to_date`.

#### Scenario: Project updated

- **WHEN** a project on «Avventura Kulthos» v2 is open in the editor and
  Claude calls `update_project_template` after v3 renamed «Inizio forte» to
  «Apertura» and added «Atmosfera»
- **THEN** the open editor shows the heading «Apertura» and an empty
  «Atmosfera» section without a reload, the project records v3, and History
  lists a Claude snapshot of the text before

#### Scenario: Already on the latest version

- **WHEN** Claude calls `update_project_template` on a project on the
  built-in «Avventura»
- **THEN** the call fails with `template_up_to_date` and nothing changes

### Requirement: Generating images through the connector

`generate_image` SHALL start a generation on one image prompt exactly as the
board's Generate does: through the account's provider, with the same checks
and limits, counted together with generations started from the board. It
SHALL take the project, the prompt and, optionally, the model, the count (1
to 4), the shape and how long to wait (0 to 50 seconds, 45 when not given).
A model or count not given SHALL be the account's setting; a shape not given
SHALL be the one the panel would pick for the prompt. The tool SHALL wait
for the job to end or for the wait to pass, SHALL never stop the job, and
SHALL answer the job id, the prompt, the provider, model, count and shape
used, whether the job is finished or running, the images that arrived (name,
width, height, cost and Atelier id), the number that failed and the job's
error. Images it generates SHALL be marked as Claude's. Its description
SHALL say that it spends the user's money. A refusal SHALL carry a code and
a sentence a model can act on, and SHALL start nothing.

#### Scenario: Two images generated

- **WHEN** Claude calls `generate_image` on S2's prompt 1 with count 2 and
  both images arrive within the wait
- **THEN** the answer says finished with two images and their costs, and
  the board shows S2's prompt 1 Received with two images added by Claude

#### Scenario: Defaults

- **WHEN** the account's settings are GPT Image 2.6 and 2 images, and
  Claude calls `generate_image` on a PC prompt with only the two ids
- **THEN** 2 images are generated with GPT Image 2.6 in the shape 2:3

#### Scenario: Still running

- **WHEN** the images have not arrived when the wait passes
- **THEN** the answer says running with the images so far, and the job goes
  on

#### Scenario: No key

- **WHEN** the account has no key or token for its provider
- **THEN** the tool answers the error `no_key` and nothing is started

#### Scenario: Already generating

- **WHEN** a generation is running on that prompt, started from the board
- **THEN** the tool answers the error `busy`

#### Scenario: Read grant

- **WHEN** a client whose grant is read-only calls `generate_image`
- **THEN** the tool answers `insufficient_scope` and nothing is started

### Requirement: Attaching an Atelier image through the connector

`attach_atelier_image` SHALL take a project, an image prompt and the id of
an image in the user's Atelier, download the original from Atelier with the
account's Atelier token, and add it to the prompt as a received image. It
SHALL take the three ids and nothing else: no URL and no image bytes. It
SHALL work whichever provider the account generates through. It SHALL accept
PNG, JPEG and WebP by the file's bytes, within the image size limit and the
account's quota. It SHALL answer the prompt, the Atelier id, the file's
name, type, size, width and height, and whether the same image was already
on the board; attaching the same image again SHALL add nothing. Every
refusal SHALL leave the board as it was and SHALL carry a code and a
sentence a model can act on: `no_atelier_token` without a readable token,
`atelier_unavailable` on a server without an Atelier address,
`atelier_image_not_found` for an id Atelier does not know, `token_rejected`
when Atelier rejects the token, `unsupported_type` for another kind of file,
`quota` when the account's files are full. The token SHALL never appear in
an answer or an error.

#### Scenario: Image attached

- **WHEN** Claude calls `attach_atelier_image` with an NPC prompt and the id
  of a 1024×1536 PNG in the user's Atelier
- **THEN** the answer names the new file, `image/png`, 1024 by 1536, and
  `get_board` shows the prompt with one more file

#### Scenario: Attached twice

- **WHEN** Claude attaches the same Atelier image to the same project again
- **THEN** the answer says it was already there and the board has no new
  file

#### Scenario: No token

- **WHEN** the account has no Atelier token saved
- **THEN** the tool answers `no_atelier_token` with «Add your Atelier API
  token in Promptbook’s Settings first.»

#### Scenario: Unknown image

- **WHEN** the id is not an image Atelier knows
- **THEN** the tool answers `atelier_image_not_found` and the board is
  unchanged

#### Scenario: Unknown prompt

- **WHEN** the prompt id is not an image prompt of the project
- **THEN** the tool answers `unknown_prompt` and Atelier is not called

### Requirement: Column marks through the connector

`update_project_template` SHALL accept `writeColumns`, false by default, which writes the new version's column as a mark on each part of the document that takes a column and has no mark, as the app's update dialog does. The tool SHALL never change a mark already in the text. The
description of `add_scene` SHALL show the mark on the block fields that
take a column and say it is optional. The description of
`save_template_version` SHALL name the column properties of a template and
the sections and scene fields that accept them. Section names, targets and
titles the tools answer SHALL NOT hold a mark.

#### Scenario: Update with marks

- **WHEN** Claude calls `update_project_template` with `writeColumns: true`
  on a project whose text has `## Orologio`, after the new version moved
  «Orologio» to the side column
- **THEN** the text reads `## Orologio {laterale}`, the project records the
  new version, and History lists a Claude snapshot of the text before

#### Scenario: Default leaves the text alone

- **WHEN** Claude calls `update_project_template` without `writeColumns`
  and the new version only moved «Orologio» to the side column
- **THEN** the text is unchanged and the project records the new version

#### Scenario: Targets without marks

- **WHEN** the document has `## Orologio {laterale}` and Claude calls
  `get_outline`
- **THEN** the section is listed as «Orologio»

#### Scenario: Save a column

- **WHEN** Claude sends `save_template_version` a body whose «Orologio»
  section has `pdf: { column: 'side' }`
- **THEN** the version is saved and the answer's `changes` lists the column
  change of «Orologio»

### Requirement: General music prompt tools

`add_music_prompt`, `update_music_prompt` and `remove_music_prompt` SHALL
need edit access, count as writes and store no snapshot, on an adventure, a
one-shot or a campaign. `add_music_prompt` SHALL take a project id, a
title, a style and lyrics, append a General music prompt marked as Claude's
and dated now, and answer its id; it SHALL refuse an empty title and texts
over the limits. `update_music_prompt` SHALL take a music prompt id and a
new title, style, lyrics or several, refusing an empty title.
`remove_music_prompt` SHALL take a music prompt id, remove the prompt and
send its tracks to the Unmatched tray, deleting no file, and answer how many
tracks moved. An id that names no General music prompt SHALL answer
`unknown_music`. A title that a scene or another General music prompt
already has SHALL be written with a warning naming it.

#### Scenario: Music prompt added

- **WHEN** Claude calls `add_music_prompt` on «L'Ancora di Sabaoth» with the
  title «Tema di Sabaoth», a style and lyrics
- **THEN** the board's General tab shows its card «by Claude · just now»
  without a reload, and the answer holds the new prompt's id

#### Scenario: Music prompt on a campaign

- **WHEN** Claude calls `add_music_prompt` on the campaign «Kulthos» with
  the title «Tema della campagna», a style and lyrics
- **THEN** the campaign's General tab shows its card «by Claude · just now»
  without a reload

#### Scenario: Title already used

- **WHEN** Claude adds the General music prompt «Ordini del Re» while S3 has
  that title
- **THEN** the prompt is written and the answer warns that the title is also
  S3's

#### Scenario: Music prompt removed

- **WHEN** Claude calls `remove_music_prompt` on «Tema di Sabaoth», which
  has two tracks
- **THEN** the card leaves the board, the two tracks wait in Unmatched, and
  the answer says 2 tracks moved to Unmatched

#### Scenario: Unknown id

- **WHEN** Claude calls `update_music_prompt` with an id that names no
  General music prompt
- **THEN** the tool answers `unknown_music` and nothing is written

### Requirement: References through the connector

`get_board` SHALL list, for each image prompt, its images with an id, a name and whether each is chosen and generated, and the ids of the prompt's references. `generate_image` SHALL accept `references`, up to three image
ids of the same project: left out, the generation uses the prompt's
references; given, also empty, the generation uses the list and the prompt
remembers it. The tool's answer SHALL name the references sent. A refusal
SHALL carry the same sentence as in the app.

#### Scenario: Claude keeps a face

- **WHEN** Claude reads `get_board`, takes the id of the chosen image of
  «Padre Anselmo» and calls `generate_image` on a prompt of S2 with
  `references: [<that id>]`
- **THEN** the generation is sent with that reference, the answer lists it,
  and the board shows «References: Padre Anselmo» on the prompt

#### Scenario: Left out

- **WHEN** Claude calls `generate_image` without `references` on a prompt
  that has one
- **THEN** the generation is sent with the prompt's reference

### Requirement: Image prompt rules follow the generation setting

The server SHALL give every account the same image prompt rules, whatever
its generation setting. `get_board` SHALL answer `imageRules` with the
style `generator` and the rules. The rules SHALL ask for natural prose in
English, quoted text for words in the image, exclusions as a sentence, and
no flags except a final `--ar` of 16:9, 3:2, 1:1 or 2:3. They SHALL NOT
name Midjourney and SHALL NOT say that the account generates on the board.

#### Scenario: Account that generates on the board

- **WHEN** an account whose OpenRouter key is saved calls `get_board`
- **THEN** `imageRules.style` is `generator` and its rules name `--ar 2:3`
  and do not name `--v 8.1`

#### Scenario: Account without a key

- **WHEN** an account with no key or token saved calls `get_board`
- **THEN** `imageRules.style` is `generator` and its rules are the same as
  for an account with a key

#### Scenario: No Midjourney in the rules

- **WHEN** any account calls `get_board`
- **THEN** the text of `imageRules.rules` does not contain «Midjourney»

### Requirement: Updating a project's details through the connector

`update_project` SHALL change a project's title, status and front matter
fields, any of them in one call. A title SHALL be written both as the
project's title and in the front matter key with the role `title`. The front
matter key with the role `system` SHALL also set the project's system. Only
keys of the project's template SHALL be accepted. Every other line of the
document SHALL keep its bytes. Front matter that cannot be read SHALL be
refused with `invalid_front_matter`. A snapshot SHALL be stored first when
the text changes.

It SHALL also take a seed while the project's seed is empty. When the seed
has a different text, the call SHALL be refused with `seed_exists` and change
nothing.

#### Scenario: Project renamed

- **WHEN** a project is open in the app and Claude calls `update_project`
  with the title «La fiera di Catania»
- **THEN** the open app, the projects list and the front matter's `titolo`
  show the new title without a reload, and no other line changed

#### Scenario: Status only

- **WHEN** Claude calls `update_project` with only the status in progress
- **THEN** the status changes and no snapshot is stored

#### Scenario: Unknown key

- **WHEN** Claude sends the front matter key `colore`, which the template
  does not have
- **THEN** the call fails with `unknown_key`, lists the valid keys, and
  nothing changes

#### Scenario: Empty seed filled

- **WHEN** Claude calls `update_project` with a seed on a project without one
- **THEN** the project has that seed, and no snapshot is stored

#### Scenario: Seed already written

- **WHEN** Claude calls `update_project` with a seed and a title on a project
  whose user wrote a seed
- **THEN** the call fails with `seed_exists`, and the seed and the title stay

### Requirement: Editing one passage through the connector

`edit_section` SHALL replace one passage of a target with a new text when the
old text occurs exactly once in the target's current text, and SHALL
otherwise refuse with `text_not_found` or `text_not_unique`. The rules of
`replace_section` on headings, reported problems, snapshots and undo SHALL
apply.

#### Scenario: One line changed

- **WHEN** Claude sends a line of S3 and its new wording
- **THEN** only that line changes, and Undo puts it back

#### Scenario: Passage found twice

- **WHEN** the old text occurs twice in S3
- **THEN** the call fails with `text_not_unique` and the count, and nothing
  changes

### Requirement: Replacing several sections through the connector

`replace_sections` SHALL replace 1 to 20 targets in one transaction, each
with the hash of the text Claude read, and SHALL write none of them when any
is refused. Targets that overlap SHALL be refused with
`overlapping_targets`. One snapshot SHALL be stored for the whole call.

#### Scenario: One stale hash

- **WHEN** Claude sends S1, S2 and S3, and the user typed in S3 since it was
  read
- **THEN** the call fails with `changed_since_read`, names S3, and S1 and S2
  are unchanged

### Requirement: Moving a section through the connector

`move_section` SHALL move a section before or after another one, or in a
campaign a heading before or after one of the same level, with its text
unchanged. Scenes, challenges, sheets and characters SHALL be refused with
`not_movable`. The template's order SHALL stay the one the checks expect: a
section out of order SHALL be written and reported.

#### Scenario: Section out of the template's order

- **WHEN** Claude moves «Indizi» before «Scene»
- **THEN** the section moves, and the result lists the `section.order` error

#### Scenario: A challenge is not moved

- **WHEN** Claude calls `move_section` with the challenge S1
- **THEN** the call fails with `not_movable` and the text is unchanged

### Requirement: Snapshots through the connector

`list_snapshots` SHALL list a project's snapshots, newest first, without
their texts, optionally of one kind. `restore_snapshot` SHALL put a
snapshot's text back as the whole document, after storing a snapshot of the
text it replaces, and SHALL answer that snapshot's id. Open editors SHALL
show the restored text without a reload.

#### Scenario: Restore taken back

- **WHEN** Claude restores a snapshot, then restores the one whose id the
  first call answered
- **THEN** the document reads as it did before the first call

#### Scenario: Snapshot of another project

- **WHEN** Claude sends the id of a snapshot of another project
- **THEN** the call fails with `not_found` and nothing changes

### Requirement: Correcting a brainstorm entry through the connector

`update_brainstorm_entry` SHALL change the fields sent of an entry Claude
wrote, its date included, and SHALL refuse an entry the user wrote with
`not_claudes_entry`. `add_brainstorm_entry` SHALL accept an optional date. A
date in the future SHALL be refused. The log SHALL stay ordered by date.

#### Scenario: Older note copied

- **WHEN** Claude adds an entry with the date 2026-10-04 to a log whose
  latest entry is of 2026-12-01
- **THEN** the entry stands below the newer ones, in the app too

#### Scenario: Entry by the user

- **WHEN** Claude calls `update_brainstorm_entry` on an entry written in the
  app
- **THEN** the call fails with `not_claudes_entry` and the entry is unchanged

### Requirement: Moving a project to the bin through the connector

`trash_project` SHALL move a project to the bin as the app does, and SHALL be
annotated as destructive. Its description SHALL say to use it only when the
user asks. No tool SHALL restore a project from the bin or empty it.

#### Scenario: Superseded project

- **WHEN** Claude calls `trash_project` on a project
- **THEN** the project leaves the list, the app's bin shows it, and the user
  can restore it there

### Requirement: Changing single entries of a template through the connector

`patch_template` SHALL apply 1 to 50 changes (set, add, remove, move) to one
of the user's templates and save the result as its next version, all or none.
A row SHALL be named by its uid or its name, never by its position. The rules
of `save_template_version` on the base version, the schema, the locked rows
and equal bodies SHALL apply. A path that names nothing, or a key the
template does not have, SHALL be refused with `unknown_path`.

#### Scenario: One requirement changed

- **WHEN** Claude sets `["sections", "Clima", "requirement"]` to `optional`
  on v3 of «Avventura Kulthos»
- **THEN** v4 is saved with that one change, and the answer lists it

#### Scenario: Sections reordered

- **WHEN** Claude moves the section «Clima» before «Premessa»
- **THEN** the next version has the new order and every row keeps its uid

#### Scenario: One change refused

- **WHEN** the second of two changes removes a locked section
- **THEN** the call is refused and no version is saved

### Requirement: Challenges through the connector

A challenge SHALL be a target like a scene, named by its id: `get_outline`
SHALL list it with the kind `challenge`, and `read_document`,
`replace_section`, `edit_section` and `replace_sections` SHALL take it, with
the same guards and reports. The board tools SHALL take a challenge's id
wherever they take a scene's, when the appendix has its row, and their
descriptions SHALL say so.

#### Scenario: Read and replace a challenge

- **WHEN** Claude reads the target «S1», a challenge, and sends
  `replace_section` with the hash it read
- **THEN** only the text of S1 changes, and the result reports the problems in
  it

#### Scenario: Prompts for a challenge

- **WHEN** Claude calls `set_scene_prompts` for the challenge S1, which has an
  appendix row
- **THEN** the prompts are written on the row S1 of the board

### Requirement: Adding a challenge through the connector

`add_challenge` SHALL append a challenge at the end of the section with the
role `challenges`, with the next free number after the template's challenge
prefix. It SHALL take the arguments of `add_scene` and answer as it does:
problems SHALL be reported and never refuse the challenge, a snapshot SHALL be
stored first, and undoing the edit SHALL remove the challenge alone. It SHALL
refuse a project whose template or document has no such section with
`no_challenge_section`, and a campaign with `not_an_adventure`, writing
nothing. The server instructions SHALL name the tool.

#### Scenario: A challenge added

- **WHEN** a document has the challenges S1 to S3 and Claude calls
  `add_challenge` with the title «Il maresciallo»
- **THEN** `### S4. Il maresciallo` stands at the end of «Sfide», and the
  result names S4 and lists its missing fields

#### Scenario: A template without challenges

- **WHEN** Claude calls `add_challenge` on a project on «Avventura»
- **THEN** the call fails with `no_challenge_section`, saying that the
  template has no section for challenges, and nothing is written

#### Scenario: Undo

- **WHEN** the user undoes Claude's `add_challenge` from the banner
- **THEN** S4 and the blank lines before it are gone, and text typed elsewhere
  since stays
