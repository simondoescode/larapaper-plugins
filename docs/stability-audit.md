# Phase 6 stability audit

## Changes
- ImageMagick uses a single lazily started, sequential worker, recycled after 24 jobs or 30 seconds idle. Abandoned queued captures are removed, active work stays under a watchdog. The WASM initializer runs once per worker.
- The hosted PHP queue skips cancelled requests that have not begun. Existing per-request timeout and separate editing/rendering runtimes remain. The selected plugin file index is reused per workspace version, but its files are remounted to prevent template writes from leaking across renders.
- Compact Display controls: fixture actions in a menu, device settings and overflow in a popover; mobile spacing and short-screen scrolling adjusted.
- Offline status banner, preloads for app modules, workspace tab closes only after successful navigation.
- Browser smoke checks command palette, search, mobile controls and offline reload. Queue unit tests check reuse, ordering, cancellation and restart.

## Measurement plan
No performance numbers are claimed without measurements. Record cold/warm initial load, first and repeated Blade renders, first and repeated e-ink capture, compare mode and peak memory on a desktop and actual Android device. Compare under the same browser, viewport, fixtures and network conditions. In DevTools Performance and Memory, inspect long tasks, worker startup, WASM heap retention and screenshot allocations. Confirm that edits do not leak between plugins. Browser and worker timings vary by hardware.

## Remaining verification
Manual mobile touch interactions, dark theme, folder permissions/conflicts, repeated e-ink captures and long sessions still need testing. The browser smoke suite is not exhaustive. Runtime separation remains intentional.
