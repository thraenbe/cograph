# Changelog

All notable changes to CoGraph are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **`.mts` and `.cts` files** are analyzed as TypeScript, like `.ts`: in the graph, the file view, the
  colours and on save. Declaration files (`.d.mts`, `.d.cts`) stay out, like `.d.ts`. The first start
  after the update analyses the workspace once more.
- **Open in browser.** A button in the graph panel (and **CoGraph: Open in Browser**) opens the
  graph in your default browser, served by the extension on `127.0.0.1` with a random token. The
  tab mirrors the panel: same graph, scope and colours, live, with expand, hover card, navigate,
  edit and Save Layout working through VS Code. A line under the button counts the open tabs;
  closing the panel disconnects the tab, which says so. The setting `cograph.browserView.enabled`
  (on by default) switches the loopback server off.
- **The doorway of the PR tour.** The loopback server also serves tour pages, and the graph panel
  gets the blue **Take the PR tour** button for a branch or pull request with something to tour
  (hidden in pull-request panels, dismissible for the session). The tour itself is a separate
  component.
- **PR tour entry points.** **CoGraph: Tour This Pull Request…** (open pull requests plus your
  branch against its base), **CoGraph: Tour Your Branch**, and a **Tour** button on every pull
  request in the Version Control pane and in a pull-request panel's banner, next to Leave (a
  branch tour's panel tours the branch). The blue button appears for a branch ahead of its base or
  with an open pull request, computed from local git and the pane's list, no extra network call.
  A tour opens the pull request's panel in VS Code and the tour page in the browser. In a build
  without the tour component the buttons stay hidden and the commands say so in one sentence.
  Settings `cograph.tour.*`; the AI mode is `cograph.tour.ai.mode`.
- **Licence wording for the PR Tour.** Marketplace and Open VSX builds bundle the PR Tour, a
  commercial component with private source (`COMMERCIAL-COMPONENT.md`); the extension and this
  repository stay MIT.
- **Hooks for a guided view of the graph** (`window.stageApi`): camera fits that leave room for
  overlays, a spotlight, a pulse, ghost nodes for removed functions, overlay edges, folder
  expansion and hiding the controls. Documented in `docs/tour-protocol.md`.
- **Constructor calls are edges in TypeScript, JavaScript and C++.** `new X(…)` links the caller to
  X's declared constructor, and `super(…)` (C++: a base-class initializer) links a constructor to
  its base class's. A class without its own constructor links to the nearest base constructor up
  `extends`. `new X()` on a parameter or local named like a class adds no edge. Nodes are
  unchanged; graphs gain edges (nest +8.7 %, zod +6.5 %, fmt +0.6 %). Java has had constructor
  edges since 1.4.4.
- **Names on a guided view** (`stageApi.labels`): a step names its functions and files whole,
  placed so they do not collide, and overlay edges end in an arrowhead.

### Changed
- The analyzer subprocesses can be run without VS Code (`src/analyzerSpawn.ts`); the extension's
  analysis is unchanged.
- **File names in the folder view follow the zoom.** A name grows to 13 px on screen, shrinks to
  11 px before anything is cut, and is then cut from the middle, so it keeps its start and its end.
  The function count and the ↗ cue give way to the whole name.
- The graph cache records the analyzer generation: after this upgrade, the first open re-analyses
  the workspace once instead of showing edges from the previous analyzers.

### Fixed
- **One broken Python file no longer takes Python out of the graph.** The Python analyzer caught
  only syntax errors, so deep code that exhausts the parser, such as a very long sum, or a listed
  file that had gone, ended the whole run with no output. It now skips that file and goes on.
  Every analyzer counts what it skipped and the log says how many.
- **A function's range ends at its closing brace** (TypeScript, JavaScript, Vue/Svelte script
  blocks, Python), no longer at the next definition or the end of the file. A line added after the
  last function of a file, or a class header after the last method of the class before it, no
  longer marks that function modified in the git colours, and the Version Control view no longer
  lists it as changed. Lines of a function after a nested function still count for the enclosing
  function, and Python decorators count for the function they decorate. Java, C and C++ keep the
  previous rule for now.
- **A call of a parameter or a local value is no longer linked by name** (Python, JavaScript,
  TypeScript). `f(…)` where `f` is a parameter or a local variable of the caller linked it to every
  function named `f` in the workspace. It now adds no edge; only such false edges go.

## [1.4.4] - 2026-11-12

A release for reading the graph and taking it elsewhere: a click pins a function's card
with its callers and callees in focus, older pins fade a step as a click trail, and the function
search and visibility filters sit in a search bar on the canvas. The Java analyzer now resolves
calls by declared type instead of by name, a new Markdown export writes the call-graph context of
a whole repository to files, and dependency updates patch the packages behind five Dependabot alerts.

### Added

- **Pinned function cards.** A click on a function keeps the card that hovering shows, with
  *Open function* (the source popup a click opened before), *Open file* (the editor at the
  function's line) and a close button. Several functions can be pinned at once; each pinned
  function keeps its lines and its callers and callees in focus after the pointer leaves, and
  wears a ring in the theme's focus colour (named in the Legend). Close, a second click on the
  function or Escape unpins; pins are not saved across sessions ([#157](https://github.com/thraenbe/cograph/pull/157)).
- **Click trail on pinned functions.** Each newer pin fades the lines of the older pins a step
  (newest full, then 0.7, 0.5, 0.35, the oldest stay at 0.3), arrowheads and lines between
  folders alike, so the lines of each pinned function can be told apart. Unpinning closes the
  trail up; a line between two pins takes the stronger; the hovered function's lines are full ([#157](https://github.com/thraenbe/cograph/pull/157)).
- **Markdown export** (`npm run export:md -- <repo> --out <dir>`): writes CoGraph's call-graph context for
  a whole repository to files, with no VS Code, no network and no AI. Per source file, per function and per
  feature (a list of methods, classes or files) it writes the same text the MCP tools return, without the
  reply caps, plus edge counts and TSV tables of edges, nodes and Java call sites. Java pages add class cards
  (fields, URL and asset literals), signatures, Javadoc, static constant reads and every call site with its
  target or the reason it has none. Two runs on the same code give byte-identical files. See
  `docs/export-markdown.md` ([#143](https://github.com/thraenbe/cograph/pull/143), [#142](https://github.com/thraenbe/cograph/pull/142)).
  - `--clean` replaces an existing output folder only when its `manifest.json` names the CoGraph
    exporter; a folder with any other `manifest.json` is refused and left untouched. An output path
    that is the repository or contains it is refused before anything is analysed or written (a
    subfolder such as `<repo>/export` stays allowed), and a repository path that does not exist is a
    usage error. All three exit with code 2 ([#142](https://github.com/thraenbe/cograph/pull/142)).

### Changed

- **Search and filters are on the canvas.** The function filter left the Settings panel for an always-visible
  search bar at the top right, next to the gear, with the match count inline ("No matches" turns the bar's
  border red). Its funnel holds Show Orphans, Show Libraries and Show Empty Files, and carries a dot while one
  of them is off its default. `Ctrl+F` / `Cmd+F` focuses the bar without opening Settings; on a canvas
  narrower than 520 px an empty bar folds to a magnifier. The bar moves below the timeline transport or the
  pull request banner when they share its row. Settings keeps Display and Configuration ([#158](https://github.com/thraenbe/cograph/pull/158)).
- MCP replies sort ties ordinally instead of by locale, and list direct callers and callees in location
  order instead of analysis order ([#143](https://github.com/thraenbe/cograph/pull/143)).
- Java analyzer: calls are resolved by declared type instead of by method name
  (`scripts/javaTypes.js` builds a project type table in the definitions pass,
  `scripts/javaResolve.js` resolves every receiver form with scopes). Receivers on locals,
  parameters, fields, casts, array elements, static `Class.m()` and chained calls now link;
  constructors (`new X()`, `super(..)`, `this(..)`, implicit `super()`) get edges; `super.m()`
  and bare calls follow the class hierarchy and outer classes; overloads are chosen by argument
  count and types. Receivers of unknown type get no edge instead of a name-only guess. Against
  javac on ten open-source Java games: call recall 61 % → 99.9 %, precision 51 % → 100 % ([#142](https://github.com/thraenbe/cograph/pull/142)).
- Java library nodes are keyed by class: `library::java.net.URLEncoder::encode` (was
  `library::java.net::encode`), `libraryName` is the class's full name, constructors are
  `<init>`. Calls on imported project classes no longer become library nodes. Saved Java graphs
  keep their project node ids; only library node ids change ([#142](https://github.com/thraenbe/cograph/pull/142)).
- Dependencies: lodash 4.18.1 in the Java analyzer bundle; development-only patches of msal-node,
  minimatch and qs ([#147](https://github.com/thraenbe/cograph/pull/147), [#159](https://github.com/thraenbe/cograph/pull/159)).

## [1.4.3] - 2026-11-09

A patch release that makes the canvas easier to read, with fixes from the 1.4 feedback. A dashed
outline now has one meaning, a function whose calls all leave the file shows `↗` instead of a ring,
in-file arrows end at the target's rim and a hover keeps a function's callers and callees in focus,
and no caller draws a long line to the folder title. Global + Static draws its folder boxes, an
engine switch refits the view, and child processes end when the extension deactivates. [@GoonerMAK](https://github.com/GoonerMAK)
fixed the C keyword highlight ([#139](https://github.com/thraenbe/cograph/issues/139)), and pull request copies hold regular files only ([#135](https://github.com/thraenbe/cograph/pull/135)).

### Changed
- **A dashed outline means one thing: empty or not there yet** (a file with no functions, calls
  still being parsed). With *Only calls within a file* on, a function whose calls all go to other
  files shows a small `↗` at its dot instead of a dashed ring, the same symbol as the file label's
  hidden-call count; its hover card says how many. The root frame and, in Global, library calls
  are drawn solid, and a collapsible Legend in the Folder panel names every outline and glyph.
- **In-file call arrows you can read.** Arrow heads are opaque and end at the target's rim
  instead of running under the dot. Hovering a function lifts its lines above the dots, keeps its
  callers and callees at full strength and, after a short dwell, dims the rest. A caller in a
  root-level file is drawn rim to rim or as a short stub, not as a line across the canvas to the folder title.

### Fixed
- The function popup highlights C code with C keywords, not TypeScript ones ([#139](https://github.com/thraenbe/cograph/issues/139)).
- With the Global engine and Static motion, opened folders get their folder boxes (they were never drawn, so they could not be seen or dragged), and functions are grouped by file.
- Switching the layout engine fits the view to the new layout. The graph could end up partly or entirely off screen.
- Child processes (git, gh, the analyzers) end when the extension deactivates. A pull request listing could keep running after VS Code was closed.

### Security
- **A long line no longer stalls the graph.** Removing trailing spaces and cutting comments
  backtracked over a line: a hover, a source slice or a pull request's diff on a 200 KB line took
  about 20 seconds on the extension host. It needed one such line in a file you open, a line of
  spaces ending in a word, for example. These steps now take linear time.
- **A Python file can no longer flood the extension host.** A Python warning prints its whole
  source line, once per string literal, so a one-line file of 50 KB wrote 1.5 GB to stderr, and
  CoGraph kept all of it in one string. Past 512 MiB that throws where nothing catches it. The
  analyzer now writes no warnings, and CoGraph keeps the first 64 KB of what an analyzer writes.
- **Pull request copies hold regular files only.** The copy CoGraph makes of a pull request's
  head and base wrote a committed symlink to disk as a symlink, and a pull request picks the
  link's target, so it could point at a file outside the copy. Symlinks and submodule entries
  are no longer copied. This is hardening: there is no known exploit in shipped code. The file
  list handed to the analyzers already left links out, and the only reader that followed one
  was the Python analyzer's fallback walk, which runs when that list cannot be written.
- **Pull request copies run no filters.** The copy was made with `git checkout-index`, which
  applies the commit's own `.gitattributes`. Where git-lfs is set up (`filter.lfs.*` in git
  config, which `git lfs install` and some packages do), a pull request from anyone, forks
  included, could mark a source file as LFS content and name a server in `.lfsconfig`. Opening
  that pull request in CoGraph then made git-lfs call the server and wrote its bytes into the
  copy, so the graph and the structural diff showed code that is in no commit. No credentials
  were sent, but the request showed the machine's address, could reach hosts only that machine
  can reach, and could fail the copy. Any other filter in your git config could be selected the
  same way. The copy now reads each blob from git's object store and writes it itself, so
  attributes, filters and line-ending rules do not apply. Line numbers match a checkout, but a
  source file kept in LFS now appears as its pointer text, and files are no longer executable
  in the copy. Copies made by earlier versions are made again.
- **A file name cannot make an analyzer read outside the project.** A name holding a line break
  became two lines of the analyzers' file list, and the second line could be any path. This
  needs a commit with such a name and an attacker who knows the target's path, and it reads
  source files only: their function, import and call names and their absolute path entered the
  graph, not their bodies. It was reachable from pull request copies and from a local checkout
  of such a branch; whether Git hosts accept such a name on push is not known. Such names now
  stay out of the list and out of the copy, and every analyzer refuses a listed path outside
  its root. A file of another workspace folder is therefore no longer added to this graph on save.
- **A remote's name is no longer read as an option.** A remote named like `--upload-pack=...`
  ran that command on `git fetch` when a pull request was opened. Only your own `.git/config`
  can define one, so this is hardening.

## [1.4.2] - 2026-10-27

A patch release with two new languages and a round of analyzer work from
[@GoonerMAK](https://github.com/GoonerMAK). C files get their own grammar instead of riding on
the C++ one, Vue and Svelte components appear in TypeScript and JavaScript graphs, and C++
functions that return a pointer or reference are back in the graph. The TypeScript and
JavaScript analyzers share one core now, which also removed a class of stray library nodes.
Two code scanning findings are closed, and the Marketplace listing has a new name and banner.

### Added
- **Vue and Svelte single-file components.** `.vue` and `.svelte` files are analyzed through
  their `<script>` blocks (Vue `<script>` + `<script setup>`, Svelte module + instance), so calls
  from components into `src/` modules appear in the graph. A block with `lang="ts"` goes through
  the TypeScript analyzer, a plain JavaScript block through the JavaScript one (other script
  languages, such as `lang="coffee"`, are skipped); components inherit that colour. Node
  positions, jump-to-source and the source popup use the component file's own line numbers.
  Template expressions (`@click="save()"`) are not analyzed (see README *Limitations*).
- **C.** `.c` files are analysed with the official tree-sitter-c grammar (the C++ grammar
  mis-parsed C-only identifiers such as a variable named `new`, which made whole functions
  disappear). The graph shows function definitions, header prototypes (one node per function,
  even when a header and a `.c` both declare it), direct calls, and callbacks: a function passed
  as an argument, stored in a variable or struct initializer, assigned or returned is linked
  from the function that hands it on. Calls into the C standard library become library nodes
  named by header (`stdio.printf`, `string.memcpy`). A `.h` file counts as C when its directory
  holds `.c` files and no C++ source; otherwise it stays C++. Not tracked: calls through
  pointers, macros, file-scope function tables and third-party libraries (see README,
  *Limitations*).

### Changed
- Marketplace listing: display name is now "CoGraph | Live codebase map", the description is
  "Read your codebase like a metro map", and the Marketplace page header uses the
  brand navy gallery banner. No functional changes.
- The `tree-sitter-c` grammar package is pinned to exactly 0.23.2 (a newer peer range
  conflicts with `tree-sitter-cpp` and breaks `npm install`; see CONTRIBUTING.md).
- The TypeScript and JavaScript analyzers now run on one shared core
  (`scripts/tsJsAnalyzer.js`), and all analyzers share one file walk (`scripts/sourceFiles.js`).
  The graphs they produce are unchanged, apart from the fix below.
- Dependency updates for the test and packaging tools (jsdom 30, `@vscode/vsce` 4).

### Fixed
- **C++ functions returning a pointer or reference were missing from the graph**, together
  with every call into them: `int* make_ptr()`, `const Widget& get_ref(...)`,
  `Widget& Widget::self()` and in-class declarations such as `int* get();`. The analyzer looked
  only at the outermost declarator and skipped the pointer or reference wrapper around the
  function declarator.
- TypeScript/JavaScript: a bare `toString()` or `hasOwnProperty.call()` no longer becomes a
  library node with no package name; only names a file really imports count as libraries.

### Security
- **Repository text is rendered as text, never as markup** (code scanning alert #2). The
  language legend and the context-menu headers built their HTML from language names and
  file or folder names, so a repository could inject markup into the panel. It needed either
  a committed `.cograph/graph-cache.json` or a file named like an HTML tag. The panel's
  Content Security Policy already stopped any script from running. Both are now built as DOM
  nodes.
- **The layout worker only runs its own message handlers** (code scanning alert #7). A
  message type such as `hasOwnProperty` reached `Object.prototype` and threw, which dropped
  the frame back to the main-thread simulation.

## [1.4.1] - 2026-10-24

A patch release. The two user-facing fixes come from [@GoonerMAK](https://github.com/GoonerMAK):
the timeline no longer freezes on large graphs, and a closed function popup stops listening to
the mouse. Underneath, the repository tightened its build: lint runs in CI, every Action is pinned
to a commit, and this is the first release whose `.vsix` carries a signed build provenance.


### Fixed
- **The timeline no longer stalls on large graphs while working out when library nodes
  appear.** That step looked each call's target up by scanning every node, once per call,
  on the panel's main thread. On a synthetic graph of 30 000 functions and 120 000 calls
  the step alone took about 4 s; the library nodes are now collected once, and the same
  step takes about 15 ms.
  
- **A closed function popup lets go of the mouse.** Each popup listened for mouse moves on
  the whole panel so it could be dragged and resized, and closing it never stopped those
  listeners. Every popup ever opened kept its card and source text in memory and ran on
  every mouse move (100 handlers per move after 50 popups). Closing a popup now removes them.

### Changed
- CI now runs `npm run lint` on every push and pull request. The PR template has asked for a
  clean lint since 1.1; this is what enforces it.
- Every GitHub Action in the workflows is pinned to a commit SHA with the version in a comment,
  and both workflows declare the least `permissions` they need. Dependabot keeps the pins current.

### Security
- Releases attest their build provenance (SLSA, via `actions/attest-build-provenance`). A
  downloaded `.vsix` can be verified with `gh attestation verify <file> -R thraenbe/cograph`.
- SECURITY.md names 1.4.x as the supported line.

## [1.4.0] - 2026-10-09

The release that took things away. Two of the three AI features were measured rather than
assumed, found not to work, and removed: Chat handed the whole graph to the CLI as one file,
which the CLI refuses to read above 256 KB, so it returned empty answers on most real
repositories; the AI Workflow Graph did the same and produced nothing usable on any of seven
test repositories. What replaces them needs no model at all — a local **MCP server**, so the
agent you already use can ask the graph directly, and a **Version Control** view that opens a
pull request's own commit as a graph.

Underneath, the Shelf engine started drawing the call lines inside a folder, which it had never
done since it shipped; `this.helper()` calls started resolving in TypeScript and JavaScript,
which they never had; and the graph and the Folder panel stopped disagreeing about which files
are in the project. The default view is quieter on purpose: only the calls inside a file are
drawn, function names appear when you point at one, and anything whose calls are hidden says so.

### Added
- **CoGraph as an MCP server for your AI agent.** Claude Code, Cursor, Claude Desktop and VS Code
  agent mode can now ask CoGraph's graph directly, through six read-only tools:
  `find_symbol`, `get_symbol`, `callers`, `callees`, `impact` ("what breaks if I change this",
  with the tests and entry points it reaches) and `overview` (folder tree with AI summaries,
  entry points, hot spots). Results are compact text, capped in size, and say how fresh the
  analysis is. The server is local: it reads `.cograph/` and your source files, opens no
  network connection and needs no API key. Set it up with **CoGraph: Connect an AI Agent
  (MCP)…** (also the plug icon in the CoGraph sidebar); on VS Code 1.101+ agent mode finds it
  with no setup. It answers from the last analysis, so open the project in CoGraph once.
- **Version Control: pull requests that open as a graph.** The sidebar's top pane lists the
  repository's pull requests (number, title, author, branches, check status, files changed),
  with an **Open | All** switch, a filter box once the list is long, and **Show more** for
  repositories with hundreds of them. Click a pull request and the graph shows it: every
  folder on a path to a changed file is opened, every other folder is closed, and the changed
  files are coloured green (added), orange (modified) or red (deleted). **Leave** in the
  banner, or **Leave pull request** in the sidebar, puts back the graph you had before -
  scope, open folders, detail level and frame positions.
  - The list comes from the GitHub CLI (`gh`) with your own sign-in; CoGraph stores no token.
    Not a git repository, no remote, a remote that is not GitHub, `gh` missing or signed out,
    no access and no connection each show as one readable line with a Retry.
  - **The graph is the pull request's own commit.** CoGraph fetches the PR head into a
    namespaced ref (`refs/cograph/pr/N`, your branches and index untouched), copies only its
    source files under the extension's storage, and opens them in a second, read-only panel
    titled `PR #69 · head 23834be`, with its own cache so the same head reopens instantly.
    Copies are kept within a budget of 6 trees / 400 MB; **CoGraph: Clear pull-request trees**
    empties it.
  - **Colours come from a structural diff against the merge base**, not from line numbers:
    CoGraph fetches the base branch, finds the merge base (what GitHub diffs against), analyses
    both trees and compares function by function — a function is "changed" when its source
    text differs, "added" when the base lacks it. The banner says `+35 ~13 −0 functions ·
    31 callers affected`; the sidebar lists the functions the pull request removes together
    with who called them in the base (they have no node in the head, so this list is the only
    place they appear), and counts the call edges that appear and vanish. Both analyses are
    cached under their copies, so the same pull request reopens in the time of the two fetches.
    When the base cannot be fetched the head is still shown, coloured from the pull request's
    file list, and the sidebar says so.
  - When the head cannot be fetched (offline, no git, too large, no access) the row says why
    and offers **Show in the current checkout instead**: your working tree, coloured with the
    pull request's changes, in a panel of its own as well — clicking a pull request always
    opens a new panel and never takes over your graph; **Leave** closes it. There a modified
    file is coloured function by function only when your copy is byte-for-byte the pull
    request's version; otherwise the file is coloured as a whole, and the banner says so. The
    banner and the panel title always say which tree you are looking at: `PR commit 23834be`
    or `your checkout · main`.
  - Files the pull request removes, and files that are not source code, are counted and
    listed in the sidebar rather than dropped silently.
  - A pull-request view is not saved: it follows the pull request.
  - New setting `cograph.pullRequests.unchangedFolders` (`collapse` | `hide`, default
    `collapse`): keep untouched folders in the picture, closed, or take them out of the view
    and list them under FILTERS.
- **Hover a function to see its definition.** Rest the pointer on a function for about half a
  second and a card shows its signature, its docstring or doc comment, who calls it and what it
  calls, and the first 8 lines of its code. Clicking still opens the editable source popup as
  before, and the card stays away while that popup is open. Moving across functions does not
  open cards, and each function's source is read only once (until the graph changes).

### Changed
- **"Show only this file" now removes the other folders**, the same way "Show only this
  folder" does. Only the file's own folder and the folders that contain it stay, in both
  engines; before, every other folder stayed on screen as an empty frame or box.
- **The graph now draws only calls within one file, by default.** New setting
  `cograph.display.sameFileEdgesOnly` (default on), also switchable per graph in the Settings
  panel under Display, *Only calls within a file*. While it is on, these are **not drawn**:
  every call between two different files (inside a folder and across folders, including
  Shelf's cross-folder bundles), **every call into a library** (so Show Libraries shows
  library nodes without their edges), and, **in a collapsed overview** where folders or files
  are shown as glyphs, **all edges**, because each glyph stands for more than one file. Hover a
  function to see its own hidden calls. The layout is identical with the setting on or off:
  hidden calls still pull nodes together and still count for Show Orphans. Turn it off to
  draw every call as before. The choice is saved with Save Layout.
  While calls are hidden, the graph marks where they are: a function with hidden calls and no
  visible one gets a **dashed ring** (so it no longer looks like a function that calls nothing),
  and each file name shows how many calls leave the file for other files of the project, e.g.
  `auth.py · 6 ↗44`. Both disappear when the setting is off, because the calls are drawn again.
- **Only the function you point at shows its name.** Function names are no longer drawn at
  rest; resting the pointer on a function shows its name at once (its hover card follows after
  about half a second). A dragged function and a function whose source popup is open keep their
  names, and while the filter box has text every function still shown keeps its name, so
  search results stay readable. Folder titles, file names, collapsed folder and file names,
  Class overlay names and library groupings are unchanged. Before, function names overlapped
  into unreadable text at every zoom (F28).
- **A function you point at holds still.** In the Global engine with Dynamic motion, the layout
  keeps moving while it settles, so a function used to drift out from under a resting pointer
  and its name and card gave way. The hovered function is now held in place until the pointer
  leaves (a function you placed yourself is never touched). This calms its neighbours too.

### Removed
- **Chat.** The sidebar Chat is gone. It handed the whole graph to the Claude Code / Codex
  CLI as one file, and above roughly 300 functions the CLI refused to read that file, so on
  most real repositories Chat returned empty answers (measured on axios, requests, socket.io,
  gson and CoGraph itself). Your saved conversations are not deleted: they stay in
  `.cograph/chats/`, and CoGraph says so once. Annotate Graph is unchanged.

- **The "Open Chat" button** in the graph view. With Chat gone it only focused the CoGraph
  sidebar, which the activity-bar icon already does.
- **The AI Workflow Graph.** It asked the Claude Code / Codex CLI to sort every function of the
  project into left-to-right pipeline stages. Measured on 7 repositories (express, dayjs, axios,
  requests, socket.io, gson and CoGraph itself), it produced a usable result on **none** of them.
  From about 700 functions up, the request file was over the CLI's 256 KB read limit, so the
  model returned an empty graph. On the two smaller projects the reply lost every function name,
  or 72% of the call edges. Where it did answer, its "topic clusters" were mostly the project's
  folders, which the Shelf view already shows, without an AI call or its cost (20 s to 2.5 min
  and $0.15 to $0.54 per run). The pinned Workflow card is gone. An old
  `.cograph/__workflow__.json` stays on disk and is ignored. Five settings went with it because
  nothing else read them: `cograph.graphIntelligence.model`, `.codex.model`, `.effort`,
  `.maxTurns` and `.maxBudgetUsd`. Annotate Graph keeps `.enabled`, `.provider`, `.timeoutMs`
  and its own `.annotate.*` settings.
### Fixed
- **Saving from the function popup no longer writes over the wrong lines.** A popup
  remembered the line its function started at when it opened, and Save wrote its text back
  over the region found at that line. If the file changed while the popup was open (edited
  in the editor, or another popup on the same file saved first and shifted the lines), the
  save overwrote whatever was there now. Save now only writes when the file still contains
  exactly the text the popup showed, and never when the end of the function cannot be
  found. Otherwise nothing is written.
- **A refused or unconfirmed popup save keeps your edit.** The popup now stays open until
  the save is confirmed. If it is refused, or no answer comes within 8 s, the popup keeps
  your text editable and shows the reason inline, with **Copy my edit** and, when the
  function was found again in the file, **Reload from file** (which replaces your edit, so
  it needs a second click). Saving again is safe: it still compares against the text you
  were shown.
- **The function popup shows the whole function, and only that function.** Its end used to
  be found by counting every brace, including braces inside strings, comments and regexes,
  and a body-less declaration (a Java interface method, a C++ prototype) ran on into the
  next function. So the popup could show far too much (11 000 lines for one lodash function)
  or only the first line of a multi-line signature. The end detection now skips strings,
  char literals, comments and regexes, and handles multi-line signatures, decorators,
  declarations without a body, and Python triple-quoted strings, bracket continuations and
  low-indent comments.
- **"Show only this file" while zoomed in no longer leaves a blank canvas.** When a Hide,
  Only show or subgraph change moves everything out of the current view, the view now fits
  what is still shown, even after you zoomed or panned. As long as anything in scope is
  still visible, your view is kept. The fit also covers only in-scope content, no longer
  the positions of hidden nodes. Works in Shelf and Global.
- **Shelf draws the call lines inside a folder again.** Since the Shelf engine shipped, every
  call line between functions of the same folder was created hidden: the visibility check
  compared node objects with ids and never matched. Only the cross-folder bundles were
  visible. (F27)
- **Shelf zoom detail is re-applied after every re-render.** When you zoom far out, Shelf parks
  the call lines, labels and function nodes it cannot show legibly. After a re-render (for
  example a Detail change) it used to bring everything back at full detail and keep it there
  until you zoomed across a threshold again. With in-frame lines now painted (F27), that
  dropped panning at fit-to-view on fmt from 70 to 29 fps; with this fix the view stays light.
  (F29)
- TypeScript/JavaScript: calls through `this` (`this.helper()`) now appear as edges. They were never detected before, so class-heavy code showed far fewer connections than it has (up to +42% internal edges on the test corpus). A `this` call links to the caller's own class or its base classes, never to an unrelated class that happens to share the method name.
- The graph and the Folder panel now always cover the same files. Build output (`build/`, `target/`, `CMakeFiles/`, `cmake-build-*/`, `__pycache__/`) is left out of both unless git tracks files there, so hand-written build scripts stay and generated copies go. Before, a Python package built in place (`pip wheel .`) showed every function twice, with calls linked into the copy, and the copies could not be hidden or scoped from the Folder panel. Folders that are not git repositories skip build output entirely.
- **Zoomed-out Shelf views stay lighter.** A folder frame that is too narrow on screen to read
  its title (under 40 pixels) no longer draws the title and counts; they return as you zoom in.
  On django zoomed out to fit, that removes about 1 300 unreadable titles and a third of the
  work per frame (10.1 → 6.8 ms). (F31)

### Security
- **CoGraph can no longer have an AI tool write to your files.** Chat and the AI Workflow Graph
  ran the Claude Code / Codex CLI in modes that may edit files (`--permission-mode dontAsk`,
  `--full-auto`); those were the only such calls CoGraph ever made, and they are gone with
  both features. The one AI feature left, Annotate Graph, runs Claude Code with no tools, or
  with read-only ones (Read, Grep, Glob) if you turn on source reading, and runs Codex in its
  read-only sandbox. Nothing is sent to an AI until you turn on `cograph.graphIntelligence.enabled`.

## [1.3.0] - 2026-09-24

The Shelf engine release: nested, non-overlapping folder frames with per-file slots,
simulations off the UI thread, subgraphs, AI summaries on hover, and a UX test suite.
Measured on a 3 000-function repository in VS Code: four open folders settle in 0.4 s
(was 10.7 s), pan/zoom fully expanded runs at ~57 fps (was 14), hovering costs 0.5 ms
(was 33 ms).

### Added
- **Two independent layout toggles — engine and motion.** **Shelf | Global** picks the
  engine: Shelf packs every open folder into a nested, non-overlapping frame with per-file
  slots and its own small force simulation (intra-folder calls only); Global is the classic
  single simulation. **Dynamic | Static** picks the motion on either engine: continuously
  settling, or frozen with nodes pinned where placed. Default: **Shelf + Static** — a
  deterministic, motionless map out of the box. `cograph.layout.defaultEngine`
  (`shelf` | `global`) and `cograph.layout.defaultMode` (`dynamic` | `static`) set the
  startup combination; saved layouts remember both.
- **Layout simulations run off the UI thread.** The Shelf engine's per-folder simulations
  tick in a pool of up to 4 background workers and settle as fast as the CPU allows: four
  open folders settle in ~0.4 s instead of ~10 s, "expand all" on a 3 000-function repo in
  ~1 s instead of >30 s, and the UI stays at 60 fps meanwhile. Dragging stays instant.
  New setting `cograph.layout.workers` (`auto` | `on` | `off`, default `auto`); `off` is
  the previous behaviour, and any worker failure falls back to it automatically.
- **Smooth pan and zoom on large graphs.** Folder frames outside the viewport are taken out
  of the page, and when zoomed out far enough that they carry no information the labels,
  then the call lines inside folders, then the function dots are dropped (coloured file
  slots and folder glyphs stay; only the 200 strongest cross-folder bundles are drawn).
  Zooming in brings everything back. During a pan or zoom over a very dense view, labels
  and intra-folder lines pause and return 180 ms after the gesture ends.
- **Subgraphs and "Only visualize folder"** — partial visualisation as a first-class flow.
  `CoGraph: Only visualize folder…` (command palette) picks one folder and opens the panel
  scoped to it; **⊂ Create new Subgraph** in the sidebar opens an explorer-like picker
  (expand/collapse, tri-state checkboxes, filter, file counts) and saves the chosen
  folders as a subgraph — an ordinary saved graph listed with a ⊂ glyph. Folders left out
  stay listed under FILTERS in the Folder panel, where **Visualize** brings one in; **Show
  whole project** exits; Save keeps the scope with the layout.
- **Hide folder / Hide file hide the folder or file entirely** — its frame or slot leaves
  the layout and the shelf closes the gap (the Global engine drops its box or circle).
  Right-click a file slot (Shelf) or a file circle (Global) for **Hide file** / **Show only
  this file**, mirroring the folder menu. Every hide appears as a chip in the Folder
  panel's FILTERS section and is reversible one by one or with **Show all**; hidden
  folders and files are saved with the layout.
- **Annotate Graph (AI)** — every folder and file gets a one-sentence summary of what it
  is responsible for, shown in a new hover card. Start it from the pinned card in the
  CoGraph sidebar or with `CoGraph: Annotate Graph`. By default only a locally built
  digest is sent (paths, function names with their signature lines, import names, leading
  comments — no function bodies, and with Claude Code the AI cannot open files);
  `cograph.graphIntelligence.annotate.readSource` lets the AI read source files
  (read-only) for better summaries. You confirm an estimate before anything is sent, see
  the running cost, and the run stops at `annotate.maxRunBudgetUsd` (default $2) keeping
  what is done. Editing a file only marks its summary "outdated"; **Update** re-annotates
  just those. Summaries are stored locally in `.cograph/annotations/`. Measured with
  Claude haiku: about $0.09 and 70 s for a 180-path repository.
- **Hover card** for folders and files in both engines: name, path and static facts
  (files · functions · languages), plus the AI summary once generated. Works with AI
  features off.
- **Folder chrome**: open folders draw as manila folders — an empty flap top-left, a
  shallow step, the name inside the body with file/function counts on the same line;
  collapsed folders draw as a closed-folder silhouette with the name on it. Cross-folder
  calls render as one aggregated bundle per folder pair (weight on the stroke, fixed-size
  arrowheads at the flap); hovering a node shows its individual cross links.
- **File slots are draggable**: grab a slot by its label band and place it anywhere inside
  its frame — it pins there (saved with the layout), its functions ride along, and the
  other slots re-pack around it.
- **One Forces box** in the left toolbar replaces the sliders split between two panels. It
  shows only what the current engine uses (Shelf: Repel, Link, "Keep near file"; Global:
  Center, Repel, Link, File Cluster) and an inline **"show more forces"** expander reveals
  the advanced controls (Global: Repel range, Damping, Collision Padding; Shelf: Damping,
  Collision Padding). Under Static motion the box shows a hint instead of dead sliders.
  Reset restores every force.
- **Global guard**: switching to the Global engine with more than 4 000 simulated nodes
  shows a hint first ("lower Detail first, or click Global again to switch anyway"); a
  second click within 6 s switches. Saved Global views always open directly.
- Saved layouts v2: layouts persist the drill-down expansion, detail depth, packed frame
  rectangles, hidden folders/files and the subgraph scope. v1 layouts still open.
- d3 is bundled with the extension instead of loaded from a CDN: the graph opens offline
  and the webview's content-security policy allows no external host.
- Local-only performance instrumentation behind `cograph.debug.perfLog`, plus
  `CoGraph: Load Synthetic Repo (Perf Dev)` to reproduce large-repo numbers.

### Changed
- **Global engine defaults retuned** from a force sweep over three repositories: Center
  0.08 (was 0.025), Repel 450 (was 250), File Cluster 0.36 (was 0.2) and a new **Repel
  range** of 850 px (was unlimited), so a whole repository fits the viewport with readable
  file clusters instead of specks. Saved layouts keep their positions and their own
  values; the Folder Repel, File Repel and Link distance sliders are gone from the Global
  box and Slot padding and Link distance from the Shelf box (they had no measurable effect).
- **Call resolution on large repositories changes.** A call by bare name (`get()`,
  `this.size()`) used to be linked to *every* function with that name in the workspace.
  When a name has more than 8 definitions, the candidates are now narrowed to the caller's
  file, then its directory, then its top-level package; if more than 8 remain the call is
  left unresolved. Repositories where no name has more than 8 definitions produce
  byte-identical graphs; large ones lose their "hairball" edges (guava now analyses at all:
  146 602 edges instead of a 2.65 M-edge crash; junit5 250 564 → 29 784). The output
  channel reports `N ambiguous calls narrowed, M dropped` per language.
- **Interaction cost no longer grows with graph size.** Hovering highlights only the node's
  own links (33 ms → 0.5 ms at 3 000 nodes), dragging re-draws only its folder frame
  (53 ms → 0.2 ms per mouse move), typing in the search box touches only the elements
  whose visibility flipped (78 ms → 10 ms), and zooming no longer rewrites every label.
- Saving a file no longer blocks the extension host on git subprocesses; only functions
  whose git status changed are sent to the graph; the analysis cache is written in the
  background; the analysis result is no longer serialised and re-parsed on its way to the
  panel.
- The editor-title command is named **"CoGraph: Open or Reset Layout"** (it opens a fresh
  layout rather than loading a saved graph; the command id is unchanged).
- The language-colours toggle is labelled **Language**; folder colours gain ~14 points of
  saturation; re-packs animate (~200 ms glide) instead of jumping.
- AI provider calls share one process helper (timeout, output cap, cancel); Annotate Graph
  uses a narrow call that never runs a write-capable CLI mode and skips the CLI's default
  context (a small haiku call: about $0.19 → $0.005).

### Fixed
- **Blank graph on first open.** The graph data was sent to the panel on a timer and was
  silently lost when the panel's scripts were still loading. The panel now tells the
  extension when it is ready and the data waits for that (0 of 40 cold opens blank, was
  1 of 13).
- **Saved views now come back under the Global engine** (since v1 saves, the restore
  landed on the fresh panel's default expansion). Shelf layouts restore deterministically
  from the saved payload alone.
- **Dragging a folder frame no longer makes it leap around**: the drag is measured against
  the stable canvas; frames stay inside their parent on all four sides, the drop stays
  exactly where released, only siblings that intersect it shift, and cross-folder bundles
  hide while dragging.
- **Shelf + Static first load rendered big file slots as overlapping blobs** (the true
  mechanism behind the earlier "nodes outside their slot" reports): placement is now an
  explicit per-node stamp; unstamped nodes always grid.
- The first load fitted the viewport to the folder skeleton, not the final graph; the view
  now re-fits when the layout outgrows or shrinks below the automatic fit — never after the
  user has zoomed. A single collapsed glyph no longer fills the viewport at Detail 0.
- The Global layout could run away on deeply nested repositories and freeze the page for
  minutes at extreme force values: the nested folder cluster pull is now capped at a stable
  bound (invisible on shallow repositories).
- Shelf + Dynamic: force sliders and drag reheats did nothing after a Detail change; only
  four folders moved at a time after a slider change; a function node dropped outside its
  file slot now snaps back.
- Hovering a folder glyph with many cross-folder calls no longer flickers; hovering a file
  slot label opens its card; Node Size changes re-pack the static grid; collapsed glyphs
  stay inside their frame; switching Global → Shelf mid-settle no longer floods the console
  with NaN errors, and neither does hiding a folder in the Global engine.
- Booting with Global + Static no longer shows an un-fitted first screen; "Show Libraries"
  is disabled with a hint under Shelf instead of silently doing nothing; light themes reach
  JS-painted colours; static-mode label clutter in dense slots is tamed.
- Huge Java repositories no longer crash the analyzer out of memory; an oversized result
  ends with a readable "graph too large" message.
- Chat checks the AI-features setting on the host side as well as in the sidebar.
- Collapsing a folder whose descendants were still expanded could crash the classic layout
  ("node not found"); the visible-frontier mapping now checks the whole ancestor chain.

### Removed
- The **Class** and **Connect** group-by lenses. Group-by-File is the only lens; saved
  views carrying the old values load silently as File. The separate OOP **Class overlay**
  button is unchanged.

### Development tooling (not shipped in the .vsix)
- `uxtest/` — UX test suite: drives the real webview HTML in Chromium against a scripted
  host on any repository (`npm run uxtest`), records a captioned video, a keyframe and
  layout metrics per step, reports invariant findings, runs force sweeps with a ranked
  contact sheet (`uxtest:sweep`), builds an HTML report with a review rubric
  (`uxtest:report`) and drives real VS Code via Playwright Electron (`uxtest:vscode`).
  `--ext-root` runs the suite against another checkout. It found 25 defects during this
  release, all fixed above.
- `scripts/perf/` — headless-Chrome and in-editor benches (`npm run perf:bench`).

## [1.2.0] - 2026-08-28

### Added
- Live match count under the function filter box, red when nothing matches.
- Escape unwinds one level at a time: function popup, then filter query, then settings panel.

### Fixed
- Ctrl+F / Cmd+F opens the settings panel before focusing the filter box (the box is hidden with the panel, so the shortcut did nothing while it was closed).

## [1.1.1] - 2026-07-03

### Fixed
- The AI Workflow Graph renders while the folder drill-down is active (previously the payload was silently folded into the drill-down skeleton and never displayed).
- Leaving the Workflow view restores the drill-down's folder expansion and detail slider instead of resetting them.
- Folder drill-down boxes, file circles, and repel forces work in saved layouts where the legacy folder overlay was toggled off.
- Aggregated drill-down edges are marked provisional if any of their underlying calls touches an un-parsed subtree (previously only the first call was considered).
- Failures when opening the AI settings page are surfaced instead of silently ignored.

### Changed
- Build fixed for TypeScript 6 (`types: ["node"]` in tsconfig); dependency updates (TypeScript 6.0.3, glob 13, CI actions).

## [1.1.0] - 2026-06-26

### Added
- Folder navigation overhaul: the File lens is now a drill-down with folder boxes, file circles, and a detail slider.
- Opt-in enablement gate for AI features — nothing runs against an AI provider until you explicitly enable it (transparency).
- Folder Repel Force slider and a "view more forces" shortcut in the settings panel.
- Distinct folder / file / function glyphs for large repositories.

### Changed
- Unified clustering into a single `viewMode` state machine with shared edge aggregation.
- Large-repository handling: instant folder skeleton, lazy per-folder subset parsing, aggregated edge weights, a background indicator with cancel, incremental on-save re-parse, and a lower auto-engage threshold.

### Fixed
- Empty graph on first analysis — analyzer failures are surfaced instead of swallowed.

## [1.0.5] - 2026-06-13

### Added
- C++ language support via `web-tree-sitter` (pure WASM grammar).
- AI Workflow Graph view (backend → frontend, 10 detail levels).

### Changed
- Java and C++ analyzers cache the parse tree for a single-pass analysis.
- C++ call resolution is now receiver-aware.

## [1.0.4] - 2026-05-20

### Added
- Java language support via the pure-JS `java-parser`.
- "Open Chat" button in the graph view.
- Settings panel search with a clear button and a reset-layout option.

### Changed
- More robust analyzer subprocess management and error handling.

## [1.0.3] - 2026-05-16

### Added
- Graph Intelligence foundation: chat panel, activity-bar view, and Claude Code provider wiring.

## [1.0.2] - 2026-04-16

### Added
- Copy button on the function source popup.
- `Ctrl+F` / `Cmd+F` shortcut to focus the search bar.

## [1.0.1] - 2026-04-16

### Added
- Timeline feature (frontend and supporting analysis).

## [1.0.0] - 2026-03-17

### Added
- TypeScript and JavaScript call graph analysis.
- OOP class structure overlay (class hierarchy, fields, methods).
- Folder/file structure overlay with drag/resize support.
- Function source popup with syntax highlighting (draggable, resizable, multi-instance).
- Getter/setter detection in TypeScript and JavaScript.

### Changed
- Cross-platform Python binary resolution (Windows venv, VS Code Python extension API).

## [0.1.3] - 2026-03-17

### Fixed
- Bug fixes and stability improvements.

## [0.1.0] - 2026-03-08

### Added
- Initial release: Python call graph visualization.
- Interactive force-directed graph with node filtering.
- Git blame / language coloring modes.
- Library node clustering.
- Click-to-navigate to function definitions.

[Unreleased]: https://github.com/thraenbe/cograph/compare/v1.4.4...HEAD
[1.4.4]: https://github.com/thraenbe/cograph/compare/v1.4.3...v1.4.4
[1.4.3]: https://github.com/thraenbe/cograph/compare/v1.4.2...v1.4.3
[1.4.2]: https://github.com/thraenbe/cograph/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/thraenbe/cograph/compare/v1.4.0...v1.4.1
[1.1.1]: https://github.com/thraenbe/cograph/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/thraenbe/cograph/compare/v1.0.5...v1.1.0
[1.0.5]: https://github.com/thraenbe/cograph/compare/v1.0.4...v1.0.5
[1.0.4]: https://github.com/thraenbe/cograph/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/thraenbe/cograph/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/thraenbe/cograph/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/thraenbe/cograph/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/thraenbe/cograph/compare/v0.1.3...v1.0.0
[0.1.3]: https://github.com/thraenbe/cograph/compare/v0.1.0...v0.1.3
[0.1.0]: https://github.com/thraenbe/cograph/releases/tag/v0.1.0
