# LaraPaper Studio design system

Studio combines an IDE-like workbench with restrained e-ink character. Prefer thin dividers, compact controls, direct navigation and physical-looking display frames. No gradients, decorative cards or unnecessary motion.

## Palette and typography

Paper Light uses paper #f4f2e9, ash #e9e5da, ink #24231f and burnt orange #ad4518. Midnight Ink uses charcoal #24231f, warm surface #2b2925 and orange #f0a36f. Sage, muted gold and violet distinguish file types. UI uses system typography with a monospace code stack; no new font downloads. UI text and controls should remain legible and keyboard accessible. Respect reduced motion.

## Workbench foundation (first PR)

- Desktop activity rail, expandable active-plugin explorer, file names and dirty indicators.
- Compact command bar, workspace tabs, file-labelled section tabs and status strip.
- Workbench / code-only / preview-only focus modes. Preserve mounted editor and preview state when hiding panels. Remember layout, divider ratio and density.
- Phone Files / Code / Preview navigation and touch-sized controls.
- Warm syntax colours, dotted preview workbench and orange pixel-inspired icon.
- Existing plugin actions, source editing, search, fixtures, transform, tests and exports remain accessible.

## Next workbench iterations

Unify plugin/section tabs into independent file tabs across plugins; move search and assets/components into dedicated sidebar views; add persistent resizable bottom panel for problems, transform and test output; richer preview zoom/rulers/pixel inspection; restore recently opened files. The current explorer lists files for the active plugin, not an independent arbitrary filesystem editor. File selection uses the existing sample/layout model. Physical desktop and phone visual checks are required before declaring the redesign complete.

## Iteration 2: file-based navigation

The explorer receives lightweight file descriptors with each workspace catalog. Plugin and fixture folders expand independently without switching the preview. Open files are keyed by full plugin-relative path, not plugin or source section. Tabs show file type, dirty state and plugin name for duplicate filenames, retain the associated preview context, and recover locally per workspace after reload. Closing a tab never discards drafts. The last tab can close without removing the preview. Playground and validation remain tool views pending the bottom-panel iteration. Preview context still follows the selected plugin, fixture and layout; this is not a general filesystem editor.

## Iteration 3: docked sidebar tools

The activity rail groups navigation into Files, Search and Build. Build contains Components, Assets and JSON Data Explorer as labeled tabs. Search results open the corresponding editor and leave desktop search visible. Assets are scoped to the current plugin and insertion targets the live editable Blade cursor; non-Blade targets are disabled and diff mode is rejected. Phones use the same three destinations, with a drawer selector and the same Build tabs. Sidebar width stays constant when switching views. The source toolbar routes to the same panels. Existing file dialogs such as history and export are unchanged.

## Iteration 4: bottom developer panel

Problems, Output, Transform and Test Results sit beneath the editor/preview. A keyboard-accessible drag separator adjusts the height (20–70%); the panel can collapse or maximize. Height, last tab and open state persist. The editor selection stays unchanged when tools open; tool state is scoped to the active fixture and resets on fixture changes. Validation includes shared drafts. Output is a bounded, in-memory history of completed preview renders, not a general PHP console. Test scenario application uses the current device profile, and transform/test payloads remain temporary. Transform network and console output stays in the Transform tool. Browser smoke checks panel navigation, maximize, collapse and keyboard resize.

## Iteration 5: display canvas

The display toolbar includes fit and native-pixel zoom from 25–200%, adaptive native device rulers, illustrative 10 px slot guides, and a pixel inspector that uses the actual captured raster. Pointer and keyboard inspection report slot-relative coordinates and sampled RGB hex. Ink coverage is average image darkness and shade counts are assigned to the nearest nominal gray level, with browser fallback identified. This does not model physical ink, battery drain or refresh behaviour. Compare-layout view retains fit and guides; individual pixel inspection and explicit zoom operate in single-layout view. Zoom, rulers and guides persist locally. Captures and statistics are not stored. Existing display modes, downloadable PNGs and overflow inspection remain available.

## Iteration 6: polish and verification

Studio settings controls Paper Light, Midnight Ink, system theme, density and layout reset without modifying files or drafts. Ctrl/Command+P opens file search; command palette, save, sidebar, developer panel and adjacent tab shortcuts are documented in settings. Modal forms are excluded from global shortcut interception. Secondary file actions are grouped into a menu while Save, reset, diff and settings editor controls remain direct. Focus outlines, short-window sidebar scrolling, active-tab visibility, mobile touch targets and a branded startup screen improve consistency. Production smoke tests capture desktop light/dark, tablet and mobile screenshots of public example plugins as a short-lived CI artifact. Automated viewport checks are not a substitute for physical-device review or a formal accessibility audit.
