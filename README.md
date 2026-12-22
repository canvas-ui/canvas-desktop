# canvas · desktop

Canvas Desktop starts with a workspace navigator in its own Tauri window.
Select a path to restore its windows, tabs and focus. The Windows panel lists
its canvases, managed applications and pins. Pinned canvases keep their
original content as you switch contexts.

## Run

From a fresh `canvas-desktop` checkout, run these commands in order.

```sh
node scripts/setup-web.mjs
pnpm install --frozen-lockfile
pnpm run tauri dev
```

The setup script fetches the same `../canvas-web` revision as CI when the
sibling directory is missing. It leaves an existing checkout on its current
revision and installs its dependencies with pnpm. Run setup again when the web
lockfile changes. The desktop uses the web sources directly, so you only need
to start the desktop dev server.

Choose a saved remote or a server, then sign in with email/password or an API
token. “More sign-in options” opens the shared web login. For a browser
preview, run `pnpm dev` and open http://localhost:1420.

## Tree navigation

Choose a workspace to see its trees. Selecting an inactive workspace starts it.
The navigator caches recent trees and renders only the rows around the viewport.
Moving the cursor and expanding folders leave your current context in place.

- **↑ / ↓** move the cursor. **Page Up / Page Down** jump one screen.
  **Home / End** go to the ends of the tree when the search field is empty.
- **→** expands a folder or enters its first child. **←** folds a folder or
  moves to its parent. Click a chevron to expand or fold with the mouse.
- **Single-click** a label or press **Space** with an empty filter to activate
  a context. Its existing windows return. If the standalone document list is
  open, it follows you in the same window. If closed, it stays closed on new paths.
  Click a window in the overview to focus it.
- **Double-click**, press **Enter**, or choose **Open documents** to open the
  document list in a canvas. An existing list tab is reused.
- Type to search names and full paths, including inside folded folders.
  **Escape** dismisses navigation.
- **Alt+W / Alt+E** cycle through trees. In the navigator or fullscreen desktop,
  **Alt+Left** opens the tree and a second press shows workspaces.
  **Alt+Right** returns to the previous context.

## Fullscreen desktop

Choose **Desktop settings → Presentation → Fullscreen desktop** to display
canvases in one window. Switching presentation reloads the desktop. The browser
preview uses this presentation and shows the navigator first on a fresh profile.

- **Ctrl+Alt+Space** toggles the toolbox. For a two-pane overview open Email
  with **as tab** checked, then uncheck it and open Tasks. Drag the divider,
  focus it and use the arrow keys, or double-click to reset. The two-column
  split, active tabs and focused canvas are saved per path on this device.
- The canvas selector in the top bar switches focus, including in Focus layout.
- The previous content layout stays mounted with effects suspended for up
  to four panes, excluding browser and terminal layouts. Website tabs load
  on demand. Four hidden website views can stay warm. Older tabs reopen
  from their URL, so unsaved web forms may be lost. On Linux, native WebKit
  views occupy measured GTK overlay rectangles and hide for shell panels.

## Context windows on KDE Plasma

Choose a Canvas path, then focus a terminal or another application and press
**Ctrl+Alt+B** to attach that window. Press again to release it. In **Desktop
settings → Context windows**, choose **This context**, **Pinned**, or **Unmanaged**
for any normal application window. Selecting **This context** for a window
from another project moves it here. Refresh the list after opening more windows.
Automatic attachment is off by default. When enabled it includes new normal
windows opened on the current desktop, including those launched outside Canvas.

**Ctrl+Alt+Left** cycles navigation globally. **Ctrl+Alt+Right** returns to the previous
context. Plasma lets you reassign these shortcuts in System Settings → Shortcuts
→ KWin. Direct shortcuts such as **Ctrl+Alt+2** for the tree may be unassigned if the key is already taken. The navigator keeps recently visited trees in memory, renders the visible
rows and supports **Page Up** and **Page Down**. Arrow keys move the selection.
Click or press **Enter** to switch.

A resident KWin script moves attached windows from inactive contexts to dedicated
virtual desktops created on demand. The selected group returns to the current
desktop with its last focused window. Pinned windows stay on the working desktop.
The script leaves minimized windows minimized and ignores Canvas's own windows.
Applications keep running locally, including SSH sessions. A switch never
relaunches a closed application. Window assignments last for this desktop session.
Releasing a window restores its initial desktop membership when available.
Signing out, changing presentation or quitting normally releases all assignments
and removes empty virtual desktops created by Canvas. After a crash, use Plasma's
overview to recover windows from the Canvas desktops.

Use **Separate windows** to work with native applications side by side. With
fullscreen presentation, another window can cover the Canvas surface and vice
versa. Pinning controls context visibility, independently of stacking order.

## Separate windows

**Separate windows** is the native default. The navigator, canvases and toolbox
each have their own window. Closing the menu
keeps the tray running. The tray provides menu, mounts, minimize all, settings,
logout, restart UI, and two quit controls. **Quit** leaves mounts running.
**Quit and unmount all mounts (N)** stops desktop-managed mount processes and
unmounts the current user's Canvas FUSE mounts before exiting. The count refreshes
in the background. If cleanup fails, Canvas stays open and displays the error.

Every native window is frameless: the canvas tab strip is its title bar (drag it,
double-click to maximize, window buttons on the right, invisible resize handles
along the edges). Web pages open *inside* a canvas: a link, a saved tab or the
globe button opens a tab in that canvas by default; **shift+click opens it beside
the canvas** as a new tiled window. Each page runs in its own native webview
below the canvas chrome, with no Canvas credentials or IPC, and reports its title
and address back to the tab strip. `target=_blank` becomes another tab.

The default canvas of a path is the web UI's own canvas page for that path,
rendered inside the window through an in-memory router (the webui's strip
trick): the address bar, document list, layer widgets, renderers and editors
come along unchanged. Navigating to another tree path inside it switches the
desktop context; any other route (a document, settings, agents) turns the tab
into a *web tab* with its own location and back stack. "Open to the side" from
any webui list opens a desktop tab, or a new window on shift.

### Working with separate windows

- M0 shows compact controls. M1 lists workspaces. M2 navigates a workspace tree.
- Selecting a path restores its windows, tabs, active tabs, and arrangement.
- Context queries use the selected workspace, tree, tree type, and path. Notes,
  files, emails, messages, and saved tabs use the existing server schema filters.
- A single socket in the menu host refreshes visible context content on server
  document/tree events. Each canvas also has manual refresh and search.
- The toolbox opens new windows by default. Enable **as tab** to add a view to the
  focused window. A tab can be detached into its own native window.
- Columns, grid, and focus layouts use configurable gaps. Native bounds and
  monitor names are saved and clamped to an available monitor on restoration.
- Context/global toolbox mode persists across navigation. Global mode currently
  provides a clock and agent launcher. The agent task form uses the existing API.

The palette uses warm paper surfaces and dark green-neutral controls. Desktop
preferences switch the menu between a left sidebar and floating top bar, and
adjust the gap. The shared web theme engine is retained on web routes; desktop
uses semantic CSS tokens ready for a later theme adapter.

While a Canvas window has focus, **Ctrl+Alt+Left** cycles M2 → M1 → M0 → hidden,
**Ctrl+Alt+Space** toggles the toolbox, **Ctrl+Alt+A** opens agents, and **Escape**
dismisses panels. On KDE Plasma, Ctrl+Alt+0/1/2 opens M0/M1/M2 globally and Ctrl+Alt+Left cycles them. Reassign these defaults in Plasma System Settings → Shortcuts → KWin. The menu is present on every virtual desktop; toolbox shortcuts work in focused Canvas windows.

## Local state and extension points

Layout keys include workspace, tree, tree type, and normalized path. The webview
storage is isolated by server and account. Layout edits are saved locally and
shared between native webviews; no server metadata is overwritten. Native window
geometry lives in `~/.canvas/config/desktop-windows.json`, separately from mount
configuration. Up to 24 windows are accepted per path and inactive webviews are
bounded. Screens too small for the requested tiles produce an actionable error.

Canvas positions, client sizes, normal bounds and maximized state are saved per
server/account/path/window. The menu remembers bounds per account and placement;
the toolbox remembers them per path. Expanded and collapsed controls have separate
bounds, so opening a panel restores its last size. Drag the toolbox by its header
(or the margin around the collapsed launcher).

On KDE Plasma the shell talks to KWin over the session bus (resident context controller and short placement scripts,
`src-tauri/src/desktop/kwin.rs`). Each saved window also records its virtual
desktop(s) and compositor output; a canvas moved to desktop 6 returns to desktop 6
when its path is opened again, falling back to the desktop at the same position
and otherwise staying on the current one. On Wayland, where GTK can neither read
nor set toplevel positions, placement, tiling and maximize state are applied by
KWin as well, and re-shown windows get their saved placement back. Set
`CANVAS_DESKTOP_KWIN=0` to disable the bridge. Other Linux desktops keep native
placement without virtual desktops.

Rust records native moves/resizes directly and coalesces atomic file writes on a
background thread. Closing/hiding surfaces captures their final bounds, and quitting
flushes pending changes. Focus changes, tabs, toolbox toggles and returning to a
path preserve manual placement. New canvases cascade without rearranging existing
ones; choosing Columns/Grid/Focus or changing the gap explicitly retiles them.
Saved monitor names, work areas and scale factors support restoring logical sizes
after DPI/origin changes, with an on-screen fallback if a display is disconnected.
Existing version-1 layout files remain readable.

Components live under `src/components/{main-menu,canvas-window,toolbox,settings}`.
Each owns its view and stylesheet. The host/state contract is
`src/shell/integration.ts`; pure layout operations are in `src/shell/model.ts`;
frameless window chrome (drag, resize edges, window buttons) is `src/shell/chrome.tsx`.
Page webviews are managed by `src-tauri/src/desktop/urls.rs`; on Linux the window's
GTK box allocates the measured chrome height to the host and the remaining
height to the website, including after tab detachment and window resizing.
Other platforms place the page by bounds.
Capabilities are granted per webview label (`main`, `canvas-*`, `toolbox`), so page
webviews (`url-*`) never reach the IPC layer.
See [component integration](src/components/README.md) for extension details.

`window.__CANVAS_DESKTOP_UI__` exposes a versioned, transport-independent
`snapshot()` / `dispatch(action)` interface. It is an adapter boundary for UI
agents, not a running MCP server. Snapshots contain layout state, not credentials
or document bodies. External browser windows have no Canvas surface capabilities.

Phone pairing, cross-device layout sync and context-bound system browsers
are outside this prototype. Wayland positioning remains subject to the
compositor. Multi-monitor math is tested; real mixed-DPI, hot-plug, and
KDE/GNOME workspace behavior still need desktop-session validation.

## Performance and verification

Menu, tab, and toolbox state changes happen locally, without waiting for Rust or
HTTP. Pages, applets, editors and the full web application load on demand.
In separate-window mode one hidden renderer preloads the shared UI for the next canvas. It stays unbound
until needed, loads no documents, and starts no applets. Logical frame IDs retain
their geometry across renderer assignment and process restarts.
Native layout actions have one authoritative writer in the menu host, with
optimistic updates and acknowledged snapshots in the other windows. Hidden
canvases retain stable scope/router identities when the active tree path changes.
Unchanged layout subtrees retain their React identity, and resizing only updates
the hosted page when it crosses the compact-layout threshold. Terminal output
uses ordered Tauri channels; session lists refresh on lifecycle events rather
than polling. Window reconciliation is serialized and superseded work is
skipped. Title and ordinary focus changes bypass monitor/KWin reconciliation;
already-visible surfaces are not shown again. Geometry writes are debounced
outside interaction handlers. The toolbox has a transparent native window with
a round launcher; embedded Canvas pages use the shared address/search control
and keep content views in its Views menu.

```sh
npm run build:frontend
npm test
npm run test:ui
cd src-tauri
cargo test --lib
cargo build --features desktop-smoke-test --example desktop-smoke
cd ..
node scripts/check-shell.mjs --native
node scripts/check-shell.mjs --native --stage --window-manager
node scripts/check-shell.mjs --native --stage --wayland
node scripts/check-shell.mjs --native --scroll --wayland
node scripts/check-shell.mjs --native --working-sets
node scripts/check-shell.mjs --native --working-sets --x11
```

Browser checks use a local fixture server and headless Chrome. They cover login,
server isolation, scoped queries, per-path restoration, tabs, detach/close,
keyboard navigation, split restoration, a narrow toolbox, and the shared-web handoff.
Screenshots are written to `/tmp/canvas-tree.png`, `/tmp/canvas-desktop-foundation.png`,
and `/tmp/canvas-desktop-toolbox-mobile.png`.
The working-set check starts a private KWin session on Wayland or X11 and 14 GTK windows
using Python with PyGObject and GTK 3. It tests context membership, minimization,
focus, pinning, moving, capturing and releasing windows, and keyboard navigation and deep scrolling
on a tree of 100,000 nodes. It measures synthetic key processing and animation
frame intervals. These measurements exclude physical display latency.

The stage checks use Xvfb with xfwm4 or virtual KWin Wayland. They check
native page bounds and visibility after a split resize, menu reveal, context
switch and return. A 30-tab collection exercises lazy loading and eviction.

The separate-window smoke test uses real Tauri/WebKit windows in Xvfb with a temporary
Canvas home, and exercises surface creation, context hide/restore, tabs,
toolbox state, and geometry persistence. It requires Linux Xvfb/dbus-run-session.
It checks exact bounds through context/panel changes and a full process restart,
including a move immediately before quit. Add `--window-manager` to also run
maximize/minimize restoration checks with `xfwm4` inside the isolated Xvfb session.

The scroll test opens the web document list with 200 fixture documents in a
private KWin session. It logs WebKit’s acceleration policy and animation frame
intervals during scripted scrolling. Repeat with
`WEBKIT_DISABLE_DMABUF_RENDERER=1` to compare with acceleration disabled.
Frame callbacks measure scheduling. Physical input, visible pixel updates
and cold canvas startup need separate measurements.

## Shared frontend build

The Vite build imports `../canvas-web/src` directly and uses its public assets.
CI checks out the pinned web commit beside desktop. A standalone checkout needs
the sibling source; installed packages embed both frontends. The selected API
URL and server-scoped session are initialized before either frontend is loaded.
Service-worker registration is disabled in desktop, where native packages own
updates. Excalidraw fonts, PDF workers and wallpapers ship with the bundle.

A server change reloads the application and disposes its sockets and API clients.
For saved remotes, successful login updates the native token store. Logout does
not reimport that remote token on the next launch. Native mount discovery and
PM2 are only invoked when mount management is opened, not during desktop login.

## Shared configuration

Named remote credentials live in `~/.canvas/config/remotes.json`, using the CLI's
`url`, `auth.token`, and optional `device.token` shape. Existing remote metadata
is preserved. Selecting a remote in desktop does not change the CLI's bound
remote. `CANVAS_USER_HOME` overrides the configuration home for all integrations;
on Windows the existing CLI convention is `~/Canvas`.

The new versioned plan lives in `~/.canvas/config/desktop.json`. The old
`canvas-desktop.json` experiment is ignored; no credentials are imported from
it. Files are atomically replaced with owner-only permissions on Unix. Stop
configured mounts before changing a plan, to avoid stranding active mounts.

Each export has one PM2 process and a separate FUSE state/cache:

- `<root>/<remote>/<workspace>/Home`: direct 1:1 workspace Home export.
- `<root>/<remote>/<workspace>/Trees/<tree>`: one context or directory tree.
- `<root>/<remote>/<workspace>/Contexts`: that workspace's context views.

PM2 names follow `canvas-desktop-<remote>-<workspace>-Home`, `...-Contexts`,
or `...-Trees-<tree>`. Name components are escaped to avoid collisions and
unsafe log filenames. Start/Restart replaces legacy hashed services with the
readable name; Stop and status also recognize legacy services. Mount and mirror
share the same service identity.

Mount only provides a live read/write filesystem. Mirror is Home-only: FUSE
pins all files, retains an offline cache, uploads writes, and handles remote
removals through its mirror trash. This is a FUSE-backed mirror, not a separate
watcher syncing an ordinary folder. Trees and Contexts remain live mounts.
Git exports are deferred.

Desktop recovers the user's interactive login-shell PATH for PM2, Node and
canvas-fuse discovery, including when launched from the desktop menu. Discovery
falls back to the inherited PATH if shell startup fails or exceeds three seconds.
The same PATH is supplied to subprocesses and PM2's FUSE child.

PM2 runs foreground FUSE processes, without `--detach`. On Unix the child runs
through `/usr/bin/env -u CANVAS_SERVER -u CANVAS_API_TOKEN`, preventing stale or
empty daemon environment overrides from replacing the selected remote. Desktop
also supplies the remote's validated HTTP(S) URL explicitly; tokens still come
from the shared remote store. It stores generated
process definitions under `~/.canvas/var/desktop-pm2/`. Tokens are never written
to those definitions or passed in process arguments. Automatic crash restart
is disabled to avoid remount loops over a stale kernel mount; Restart performs
cleanup before starting again. PM2 OS-login startup is not configured here.

## Automatic builds

Every pull request and push to `main` builds native installers for Linux x64,
Windows x64, macOS Apple Silicon and macOS Intel. The shared
`.github/workflows/build.yml` workflow can also be run manually from
GitHub Actions. Download the `canvas-desktop-<target>` artifacts from the run;
they are retained for 14 days. Builds run the native scaffold tests and verify
that the JS, Tauri, Cargo and Cargo lock versions agree.

A release is a version bump pushed to `main`: `pnpm run release patch` keeps
package.json, tauri.conf.json, Cargo.toml and Cargo.lock in step, and
release.yml then creates the `v<version>` GitHub Release and attaches the
installers from the same matrix. Ordinary CI runs only upload workflow artifacts. Linux
produces Debian/RPM/AppImage packages, macOS DMGs, and Windows MSI/NSIS installers.
Builds remain unsigned; FUSE and PM2 are still external prerequisites, and
building a platform installer does not establish filesystem-mount support there.

Stable links always download the latest published release:

- Linux x64: [Debian](https://github.com/canvas-ui/canvas-desktop/releases/latest/download/canvas-desktop-linux-x86_64.deb), [RPM](https://github.com/canvas-ui/canvas-desktop/releases/latest/download/canvas-desktop-linux-x86_64.rpm), [AppImage](https://github.com/canvas-ui/canvas-desktop/releases/latest/download/canvas-desktop-linux-x86_64.AppImage).
- macOS: [Apple Silicon](https://github.com/canvas-ui/canvas-desktop/releases/latest/download/canvas-desktop-macos-aarch64.dmg), [Intel](https://github.com/canvas-ui/canvas-desktop/releases/latest/download/canvas-desktop-macos-x86_64.dmg).
- Windows x64: [Installer](https://github.com/canvas-ui/canvas-desktop/releases/latest/download/canvas-desktop-windows-x86_64-setup.exe), [MSI](https://github.com/canvas-ui/canvas-desktop/releases/latest/download/canvas-desktop-windows-x86_64-en-US.msi).
- [SHA256SUMS](https://github.com/canvas-ui/canvas-desktop/releases/latest/download/SHA256SUMS).

Publication verifies and uploads these aliases before marking the release Latest.
Original versioned filenames remain available for pinned downloads.

## Linux rendering on NVIDIA

On proprietary NVIDIA systems Canvas sets `WEBKIT_DMABUF_RENDERER_FORCE_SHM=1`
before starting GTK. WebKitGTK 2.52.6 can use GPU rendering with shared-memory
presentation. Canvas respects explicit DMA-BUF renderer settings.
`CLUTTER_BACKEND=x11` selects X11 when `GDK_BACKEND` is unset.

If the surface stays blank, quit the tray instance and try the software path.
This can slow down scrolling.

```sh
WEBKIT_DISABLE_DMABUF_RENDERER=1 pnpm run tauri dev
```

Add `GDK_BACKEND=x11` to test X11. For an installed build replace
`pnpm run tauri dev` with `canvas-desktop`.

## Rebuilding the desktop UI

`npm run build` builds the frontend, embeds it in a native release executable,
and creates installers under `src-tauri/target/release/bundle`. For a Linux
Debian installer only, use `npm run build -- --bundles deb`. `npm run
build:frontend` only updates `dist`; it does not replace an installed desktop app.

`npm run tauri dev` loads the local Vite frontend. A packaged app loads the
frontend embedded when that executable was built, and the CLI desktop launcher
uses its downloaded release. Quit the existing tray instance before launching
a rebuilt executable or installing the new package. Check the version footer
and the “Add or sign in to a remote” form to identify the new scaffold.

### Client certificate remotes

The server picker and mount setup accept PEM certificate/key paths or native file
selection. Configure the identity before the Canvas login screen. The certificate
chain is leaf-first and the RSA/EC private key must be unencrypted and protected
with user-only filesystem access. Paths are shared with CLI/FUSE via remotes.json;
key contents never enter JavaScript or remote configuration.

Desktop uses native WebKitGTK/WKWebView/WebView2 authentication handlers for the
embedded web app and protected browser windows. Certificate selection is limited
to configured HTTPS host/port pairs; unrelated certificate requests are cancelled.
Canvas password/token authentication and normal server verification remain enabled.

Windows requires explicit consent to import a missing identity into CurrentUser/My.
Existing matching identities with private keys are reused. The server picker shows
tracked imports and provides removal controls. First clear the identity from all
saved remotes and reconnect Desktop; only app-owned, unreferenced imports and keys
can be removed. Imported identities can also be used by other Windows applications.
macOS uses an application-owned session keychain, removed on orderly process exit.
Linux uses PEM credentials directly.

After renewing files or changing identity settings, use **Save and reconnect** in
the server picker. This restarts Desktop to clear native TLS sessions; restart
mounts/daemon mirrors separately. Certificate mounts require canvas-fuse 0.10.0+.

For native validation, build `cargo build --manifest-path src-tauri/Cargo.toml
--features tls-smoke-test --example tls-smoke`, then run
`node scripts/check-tls-native.mjs` from canvas-desktop. It requires sibling
canvas-common, nginx/OpenSSL, and Linux Xvfb/dbus-run-session. The test-only build
pins its private fixture server certificate/CA; production builds have no test
trust override. Windows tests require an ephemeral CI account and clean up their
fixture CA/imports. Platform runtime validation must pass before claiming support.

### Tiling and reusable windows

Desktop uses its own tree navigator and the web UI's document lists, editors and tool panels.
Preferences offers automatic tiling beside the menu or manual window placement.
The toolbox selects columns, grid or focus order and the gap; tiling preserves
frame order and respects the menu's actual position on its monitor.

The standalone document list keeps its native window and tab when navigating
between paths. Its address, search, view and document layout follow the selected
path. Windows containing other tabs stay with their saved context.

Use the pin button in a tab bar to keep a canvas visible across contexts.
Its tabs, selected view, document layout and monitor placement stay with it.
Data stays bound to the path where you pinned it. Pinned windows remain visible in
focus mode and tiling arranges other windows around them. Unpin to return the
window to the current path's layout.

The shell uses a new v2 local layout namespace. Existing v1 arrangements are not
loaded or migrated; server content and saved web views are unaffected.

### Browser controls and Terminal

The tab strip supports **+**, double-click on empty strip space, **Ctrl+T**
(new tab), **Ctrl+N** (new canvas), **Ctrl+W** (close tab), **Ctrl+Shift+T**
(reopen), **Ctrl+Tab / Ctrl+Shift+Tab**, **Ctrl+PageUp / PageDown**, and
**Ctrl+1…9**. Website tabs also support **Ctrl+L**, **Ctrl+R / F5** and
**Alt+Left / Right**. Middle-click closes a tab. Drag tabs to reorder or merge
windows, drag outside the window to detach, or use the detach button. Dragging
a lone tab moves its native window. Page identity belongs to the tab, so moving
it reparents the live webview with its history, form state and scripts intact.
Linux captures accelerators in GTK so they work while website webviews have focus.

**Terminal** is available in Apps, the content-view app picker, and the desktop
canvas launcher. Each workspace/tree/path has an independent set of local shell
sessions. Switching paths or closing a terminal canvas leaves those sessions
running; returning reattaches them with the same working directories, environment
and output. The session close button ends that shell and its jobs. Signing out
of the desktop shell or exiting the application ends its local sessions. Application
restart starts a new session manager; processes are not restored across restart.

The terminal uses xterm.js with a Rust portable-pty backend. It starts in your home
directory by default, or in the starting directory entered for the first session;
logical Canvas paths are not interpreted as filesystem paths. Session output is
bounded to 4 MiB per shell, and the manager accepts up to 128 sessions. Ctrl+C
interrupts the shell; Ctrl+Shift+C copies a selection. Website webviews cannot
invoke terminal commands. The UI app is shared with canvas-web through a terminal
transport provider; this build supplies the local Tauri transport.
