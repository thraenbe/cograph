# CoGraph

[![CI](https://github.com/thraenbe/cograph/actions/workflows/ci.yml/badge.svg)](https://github.com/thraenbe/cograph/actions/workflows/ci.yml)
[![VS Code Marketplace Version](https://flat.badgen.net/vs-marketplace/v/thraenbe.cograph?label=marketplace)](https://marketplace.visualstudio.com/items?itemName=thraenbe.cograph)
[![Installs](https://flat.badgen.net/vs-marketplace/i/thraenbe.cograph)](https://marketplace.visualstudio.com/items?itemName=thraenbe.cograph)
[![Rating](https://flat.badgen.net/vs-marketplace/rating/thraenbe.cograph)](https://marketplace.visualstudio.com/items?itemName=thraenbe.cograph&ssr=false#review-details)
[![Open VSX Version](https://img.shields.io/open-vsx/v/thraenbe/cograph?label=open%20vsx)](https://open-vsx.org/extension/thraenbe/cograph)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

> Read your codebase like a metro map — functions are stations, calls are the lines between them. Python, TypeScript, JavaScript, Java, and C++. Click to jump to code. No configuration required.

When AI writes the code, humans need a better way to understand it. CoGraph is the situational-awareness layer for agentic development: a real-time, multi-dimensional map of what is being built in your project.

![CoGraph: the activity bar, a repository opening in Shelf mode, hovering a function to see its definition, then the same graph in Dynamic and Global mode](docs/images/demo.gif)

*Opening this repository: the folders bloom open, `src/mcp` zooms in with its call lines and the
counts of calls leaving each file, hovering `relPath` shows what it is and what calls it, then the
same graph settling live and in the Global engine.*

<video src="https://github.com/thraenbe/cograph/releases/download/v1.4.0/demo.mp4" controls width="900" title="CoGraph 1.4.0 — the full demo, 36 seconds"></video>

[Watch the full 36-second version](https://github.com/thraenbe/cograph/releases/download/v1.4.0/demo.mp4) at full quality — the animation above is a shortened, lower-frame-rate cut.

## Install

- **VS Code Marketplace:** [marketplace.visualstudio.com/items?itemName=thraenbe.cograph](https://marketplace.visualstudio.com/items?itemName=thraenbe.cograph)
- **From the Extensions view:** open Extensions (`Ctrl/Cmd+Shift+X`), search **CoGraph**, and click *Install*.
- **Command line:**
  ```bash
  code --install-extension thraenbe.cograph
  ```

## Quick start (30 seconds)

1. Open any Python, TypeScript, JavaScript (Vue and Svelte included), Java, C, or C++ project folder in VS Code.
2. Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`).
3. Run **`CoGraph: Visualize Project`**.

The graph opens in a side panel. Click a function to pin its card, then open its source or
jump to its definition from there; use the toolbar to toggle overlays.

## Features

- **Static analysis, zero config** — maps every function and the calls between them using each language's native tooling: Python's built-in `ast`, the TypeScript compiler API, `java-parser` for Java, and `web-tree-sitter` with the official grammars for C and C++. No runtime instrumentation, no setup.
- **Two layout engines** — **Shelf** packs every open folder into its own non-overlapping frame with a slot per file and simulates only what is open (the default, and what keeps large repositories navigable); **Global** is the classic single force-directed graph. **Dynamic | Static** picks whether the layout keeps settling or is frozen where it was placed. Shelf simulations run in background workers.
- **Interactive graph** — zoom, pan, drag nodes and frames, and filter by function name.
- **A readable default** — only the calls that stay inside a file are drawn, so a folder shows its structure instead of a hairball (`cograph.display.sameFileEdgesOnly`, on by default; turn it off to draw every call). Function names appear when you hover one, and on every match while you filter. A function whose calls all leave its file carries a dashed ring, and each file name shows how many calls leave it — `auth.py · 6 ↗44` — so nothing looks unconnected when it is not.
- **Pinned cards** — click a function to keep its hover card on screen, with its lines and its callers and callees in focus, so you can follow a call to the other end. Pin several at once; each card has **Open function**, **Open file** and a close button, and Escape unpins all.
- **Click-to-navigate** — **Open file** on a pinned card opens the file at the function definition (with *Open Function Popup* switched off in the settings, a click on a function goes there directly).
- **Function source popup** — **Open function** on a pinned card opens a draggable, resizable popup showing syntax-highlighted source code; multiple popups can be open simultaneously.
- **OOP class overlay** — visualize class hierarchies, fields, and methods; toggle with the **Class** button.
- **Folder/file structure overlay** — hierarchical grouping by directory with drag/resize support; toggle with the **Folder** button.
- **Git integration** — color nodes by their git status (modified, new, deleted, staged); toggle with the **Git** button.
- **Language coloring** — color nodes by file/language; toggle with the **Language** button.
- **Library node clustering** — external library calls are grouped into collapsed cluster nodes (e.g. `numpy (7)`) to prevent visual clutter; click a cluster to expand it.
- **Detail / Complexity slider** — progressively cluster low-connectivity nodes to keep large projects navigable.
- **Save Layout** — persist node positions to `.cograph/<name>.json`; reopen the same graph and pick up where you left off.
- **Subgraphs** — visualize part of the project. **CoGraph: Only visualize folder…** (command palette) opens one folder and its subfolders; **⊂ Create new Subgraph** in the sidebar opens an explorer-like picker to choose several folders and saves them as a subgraph next to your layouts. Folders left out stay listed under FILTERS in the Folder panel, where one click brings them in; Save keeps the scope with the layout.
- **Version Control** — the sidebar lists the repository's pull requests (through the GitHub CLI and your own sign-in). Click one and CoGraph fetches the pull request's own commit and opens it in a read-only panel: every folder that leads to a changed file is open, the rest are closed, and the changed files are green (added), orange (modified) or red (deleted). The panel title and banner say which tree you are looking at; when the head cannot be fetched you can show the pull request in your current checkout instead. Folders without changes stay visible but closed (`cograph.pullRequests.unchangedFolders`), and the fetched commits are kept on disk so reopening is fast — **CoGraph: Clear pull-request trees** reports what they weigh and removes them.
- **Hover card** — rest the pointer on a function for its name, signature, doc comment, the first lines of its code and how many functions call it; on a folder or file for its path, size and languages, plus its AI summary once generated.
- **Hide what you do not need** — right-click a folder or a file for **Hide** or **Show only this one**: it leaves the layout entirely and the remaining folders close the gap. Every hide is listed under **FILTERS** in the Folder panel and is reversible one by one or with **Show all**, and hides are saved with the layout.
- **Forces box** — the left toolbar shows only the forces the current engine uses, with a **show more forces** expander for the advanced ones. Under Static motion it explains that forces are off instead of showing dead sliders.
- **Search bar** — top right of the canvas: filter functions by name with the match count inline; its funnel holds the visibility toggles (orphan nodes, library nodes, empty files).
- **Settings panel** — display options (node size, text size, link thickness, arrows).

## Graph Intelligence (AI features)

AI features are **off by default**. Nothing is sent to an AI provider until you turn on `cograph.graphIntelligence.enabled`. They run the **Claude Code** or **OpenAI Codex** CLI that is already installed and signed in on your machine, so requests go through your own account; CoGraph has no server of its own.

- **Annotate Graph** — a one-sentence summary of what every folder and file is responsible for, shown when you hover it.
  - By default CoGraph sends only a locally built digest: file paths, function and class names with their signature lines, import names and the leading comment of each file. No function bodies are sent, and with Claude Code the AI cannot open files. Turn on `cograph.graphIntelligence.annotate.readSource` to let it read source files (read-only) for better summaries. The Codex CLI can always read files in the workspace.
  - You confirm an estimate before anything is sent, see the running cost, and the run stops at `cograph.graphIntelligence.annotate.maxRunBudgetUsd` (default $2) and keeps what is done. As a guide, a 180-path repository cost about $0.09 with Claude haiku.
  - Editing a file only marks its summary "outdated". Nothing is re-sent until you click **Update**, which re-annotates just the outdated and missing paths.
  - Summaries are stored locally in `.cograph/annotations/` and are not committed.

## Use CoGraph from your AI agent (MCP)

CoGraph ships a local [MCP](https://modelcontextprotocol.io) server, so the agent you already use can ask the graph instead of grepping:

| Tool | Answers |
|---|---|
| `find_symbol` | Which functions match this name, and what are their ids? |
| `get_symbol` | Where is it, what does it look like, who calls it and what does it call? |
| `callers` / `callees` | Who calls this, or what does it call, up to 5 levels deep? |
| `impact` | What breaks if I change this function, file or folder, including which tests and entry points reach it? |
| `overview` | What is in this workspace or folder (with AI summaries if annotated), and where are the entry points and hot spots? |

**Set up:** run **CoGraph: Connect an AI Agent (MCP)…** from the Command Palette, or click the plug icon in the CoGraph sidebar, and choose:
- **Claude Code: just me.** This copies a `claude mcp add cograph -- node <server> --workspace <folder>` command.
- **Claude Code: whole team.** This adds the server to the workspace's `.mcp.json`.
- **Cursor** or **Claude Desktop.** This copies the config snippet.

On VS Code 1.101 and later, agent mode (Copilot) sees CoGraph without any setup.

**What it does and does not do:**
- It is local and read-only. It reads `.cograph/graph-cache.json`, `.cograph/annotations/` and your source files (for `get_symbol` slices) inside the workspace. It writes nothing, opens no network connection, runs no AI model and needs no API key.
- It answers from CoGraph's last analysis. Open the project in CoGraph once to create it. Every answer says how old the analysis is and whether files have changed since.
- The graph comes from static analysis, so calls made through dynamic dispatch, callbacks or reflection can be missing. An empty `callers` result is a hint, not proof that nothing uses the function.

## Open in browser

Click **Open in browser** under **Save Layout** in the graph panel, or run **CoGraph: Open in Browser** from the Command Palette, and the graph opens in your default browser. VS Code says "Graph opened in your browser"; **Copy URL** puts the address on the clipboard if you want it in another browser.

The tab mirrors the panel: it shows the same graph, the same scope and the same git colours, and it follows the panel as the graph changes. Expanding folders, the hover card, opening a function in the editor, editing it and **Save Layout** all work from the tab, because the extension does the work behind it. Zoom, open folders and hidden folders belong to each view. **Save Layout** saves the view you used last. A line under the button counts the open tabs.

**How it works, and what it does not do:**
- The extension serves the graph on `127.0.0.1` only, on a random port, with a new random token every time VS Code starts. A request without the token, from another host name, or a cross-site POST is refused. The token is in the URL and therefore in your browser history, but never in a log or a notification. Pages load nothing from the internet.
- The panel stays the source of truth. Closing the panel or VS Code disconnects the tab, and the tab says so. Open the panel again and the same address works again, until VS Code restarts or the feature is switched off. A pull-request panel gets a new address each time it opens.
- Colours follow VS Code's theme kind (Dark+ or Light+), not the exact colours of a custom theme.
- In Remote-SSH and Codespaces, VS Code forwards the port for you.
- An administrator can switch the feature off with `cograph.browserView.enabled: false`.

## The PR tour

The PR tour walks a reviewer, or you before you open the pull request, through a change on the graph in your browser: an overview, where the change lives, each changed function in reading order, who calls it, what was removed, which tests reach it, a security check that always runs, and a drafted description. The tour itself is a component of the Marketplace build of CoGraph; it is not in this repository, and a build from source shows no tour buttons.

Start it from the blue **Take the PR tour** button over the graph (shown when your branch is ahead of its base or has an open pull request), from **Tour** on a pull request in the Version Control pane, or with **CoGraph: Tour This Pull Request…** or **CoGraph: Tour Your Branch**. CoGraph copies and analyses the head and the base as a pull-request click does, opens the pull request's panel in VS Code and the tour in your browser on `127.0.0.1` (the same server as **Open in browser**). A branch tour covers your commits, not uncommitted changes.

Nothing is pushed, created or commented on GitHub without a VS Code confirmation that shows the exact command and text. AI narration uses the provider of Graph Intelligence and only when AI features are on. The tour's settings are under `cograph.tour.*`; the button follows `cograph.tour.button` (`auto`, `always`, `never`).

## Requirements

- VS Code 1.75+
- **Python projects:** Python 3.x available (via `python3`, a virtual environment, or the VS Code Python extension)
- **TypeScript / JavaScript projects:** Node.js — no additional configuration needed. TypeScript covers `.ts`, `.tsx`, `.mts` and `.cts`. `.vue` and `.svelte` single-file components are analyzed through their `<script>` blocks (`lang="ts"` goes to the TypeScript analyzer, plain JavaScript to the JavaScript one) and inherit the TypeScript / JavaScript colour
- **Java projects:** no extra runtime — the analyzer ships with a pure-JS parser
- **C and C++ projects:** no extra runtime — the analyzers ship with tree-sitter WebAssembly grammars
- **Pull requests in the sidebar (optional):** the [GitHub CLI](https://cli.github.com/) (`gh`), signed in with `gh auth login`

## Usage

1. Open a Python, TypeScript, JavaScript, Java, C, or C++ project folder in VS Code.
2. Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) and run **`CoGraph: Visualize Project`**.
3. The graph opens in a side panel.
4. Use the search bar at the top right to filter functions by name (`Ctrl+F` / `Cmd+F` focuses it, `Esc` clears it).
5. Hover a function to see its name, signature and first lines; click it to navigate to its definition, or open its source in a popup.
6. Toggle **Git** or **Language** coloring with the buttons in the top-left.
7. Toggle the **Class** button to overlay OOP class hierarchy and field information.
8. Toggle the **Folder** button to overlay the directory/file structure as collapsible groups.
9. Use the **Complexity** slider to collapse less-connected nodes on large graphs.
10. Click **Save Layout** to persist the current node positions.
11. Open the **Settings** panel (gear icon) to adjust layout and display options.

## Troubleshooting

- **The graph is empty.** Make sure the open folder actually contains source files in a
  supported language. For Python, confirm a `python3` interpreter is resolvable (a
  virtual environment or the VS Code Python extension is enough).
- **Python projects show nothing on Linux.** If VS Code is installed as a **snap**, its
  bundled runtime can interfere with analyzers — a deb/tarball install of VS Code avoids
  this. (CoGraph's bundled analyzers are pure-JS/WASM specifically to minimize this.)
- **A large repo feels heavy.** Since 1.3.0 the **Shelf** engine packs each folder
  into its own frame and only simulates open folders, so size hurts far less (it opens
  in **Static** motion by default — click **Dynamic** to let it settle live). If needed,
  use the **Detail** slider or the search filter — or switch the engine toggle to
  **Global** for the classic layout (`cograph.layout.defaultEngine` /
  `cograph.layout.defaultMode` set the startup combination). The Shelf engine's
  simulations run in background workers (`cograph.layout.workers`: `auto` | `on` | `off`,
  default `auto`; `off` simulates on the UI thread), and when zoomed far out labels, call
  lines and function dots are dropped until you zoom back in.
- **I cannot see any calls between files.** That is the default: CoGraph draws only the calls
  that stay inside a file, because on most projects the cross-file lines cover everything else
  (on a sample of twelve repositories they are between 26 % and 93 % of all calls). A function
  whose calls all leave its file carries a **dashed ring**, and each file name shows how many
  calls leave it (`auth.py · 6 ↗44`). Hover a function to see its own cross-file calls, or turn
  off `cograph.display.sameFileEdgesOnly` to draw them all.
- **Function names are not shown.** They appear when you hover a function, while you drag one,
  while its source popup is open, and on every match while you filter. Labels scale with the
  zoom, so drawn at rest they overlapped each other at every zoom level rather than separating
  as you zoomed in.
- **Some calls are missing.** Dynamic dispatch, `eval`, and computed/runtime-generated
  calls are not statically resolvable — see *Limitations*.

## Limitations

- Dynamic dispatch and runtime-generated functions are not tracked.
- Calls are resolved by name. When a called name has more than 8 definitions in the workspace, only those in the caller's file, then directory, then top-level package are linked; if more than 8 still remain the call is left unresolved (the CoGraph output channel reports how many).
- Cross-package call edges (into installed libraries) are intentionally excluded — external calls are surfaced through library cluster nodes instead.
- TypeScript / JavaScript analysis covers static call sites; dynamic patterns (e.g. `eval`, computed property calls) are not tracked.
- Vue and Svelte components: only the `<script>` blocks are analyzed. Calls made inside the template (`@click="save()"`, `{handler()}`, `on:click={inc}`) are not edges, `<script src="…">` and blocks in other script languages (`lang="coffee"`) are ignored, and a `</script>` inside a string or comment ends the block early. The parse-free folder view guesses TypeScript for a component until the analyzer reports the real language.
- Java and C++ analysis covers statically resolvable calls; macro-heavy or template-heavy C++ code may produce a partial graph.
- C analysis covers function definitions, header prototypes and direct calls. A function handed on as a callback (passed as an argument, stored in a variable or struct initializer, assigned, returned) is linked from the function that hands it on; the later call through the pointer (`fp(x)`, `(*fp)(x)`, `ops->open(x)`) is not, nor are macros, function tables at file scope, or calls into third-party libraries. Calls into the C standard library appear as library nodes named by header (`stdio`, `string`, …).
- A `.h` file is analysed as C when its directory holds `.c` files and no C++ source (`.cpp`, `.cc`, `.cxx`, `.c++`); otherwise as C++.
- Very large projects may require the Complexity slider or search filter to navigate comfortably.

## Contributing

Contributions are welcome! See **[CONTRIBUTING.md](CONTRIBUTING.md)** for local setup,
build/test instructions, and the PR process. Please also review our
[Code of Conduct](CODE_OF_CONDUCT.md). For bugs and ideas, use the
[issue tracker](https://github.com/thraenbe/cograph/issues); for questions and sharing,
use [Discussions](https://github.com/thraenbe/cograph/discussions).

## Security

Found a vulnerability? Please report it privately — see **[SECURITY.md](SECURITY.md)**.

## License

[MIT](LICENSE) © Bela Thrän

The Marketplace and Open VSX builds of CoGraph also contain the PR Tour, a commercial component
whose source is private. It is not under the MIT licence; see
[COMMERCIAL-COMPONENT.md](COMMERCIAL-COMPONENT.md). Everything in this repository is MIT, and a
build made from it simply has no PR Tour.
