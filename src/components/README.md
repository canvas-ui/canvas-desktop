# Desktop components

Each component folder owns its React view and CSS. Import only the shared
`DesktopServices` contract from `shell/integration.ts`, pure operations from
`shell/model.ts`, and the shared content primitives you actually need.

`shell/Stage` composes the fullscreen host, including focus and layout for
the current path. `shell/Switcher` previews workspaces and trees and commits
the selected scope on Enter. `PageHost` measures visible website bounds.
The shell hides those native views when a navigation panel or settings opens.

`MainMenu` owns the native navigator and compact window controls.
`shell/Switcher` fetches workspace trees and keeps the cursor, filter, viewport
and expanded branches local. Selecting a path restores its windows. Opening documents additionally finds
or creates a content tab. `WindowList` presents the current layout alongside
the KWin session’s managed windows.
`CanvasWindow` owns tabs and loads web content on demand. `Toolbox` owns
global and context applets. `Settings` modifies presentation preferences.
`shell/Desktop` selects the surface and owns authentication, live events,
shortcuts and the store. `shell/native` reconciles native windows.

Use `store.dispatch(action)` with the shared action reducer. Native windows
apply actions optimistically and send them to the menu host, which is the sole
layout writer and broadcasts acknowledged snapshots. Never mutate
snapshots, save credentials in layouts, or use an arbitrary display label as a
path identity. `scopeKey()` deliberately separates workspace, tree, tree type,
and path. Native window identity uses the frame ID so pins can move between paths without replacing a window. Storage failures are surfaced instead of replacing saved layouts.

Native windows are frameless. A component that owns a window draws its title
bar with `useWindowChrome` from `shell/chrome.tsx` (drag region, double-click to
maximize, `WindowControls`, `ResizeEdges`). Canvas tabs open from inside a frame
with `openTab(layout, canvas, { frame, side })`: a tab by default, a new frame
right after the source on shift+click. Browser tabs (`kind: 'browser'`) are
native page webviews below the chrome; the `PageTab` address bar is part of the
measured chrome so it stays visible when the page is shown.

Use `--ds-*` semantic tokens. Namespace selectors (`mm-`, `cw-`, `tb-`) to keep
component styles independent. Avoid layout animations on input-critical paths;
respect reduced motion and preserve accessible labels for UI automation.

The versioned `window.__CANVAS_DESKTOP_UI__` action API can be used by browser
automation or a future MCP adapter. It supports navigation, canvas creation,
tab closing, and revealing controls, with the same local operations as the UI.
It intentionally does not provide arbitrary JS execution or a network listener.
