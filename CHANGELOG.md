# Changelog

## 1.1.0 (2026-11-27)

First public release.

- **Default video quality:** auto-select the highest available quality or a cap (4K, 1440p, 1080p, 720p, 480p).
- **Smart fill:** more reliable black-bar detection. Bars must be symmetric, under 20% of the frame, end in a
  sharp edge, and agree across 3 samples, so dark scenes no longer cause over-zoom.
- Codebase restructured (`src/`), shared settings module, ESLint + Prettier, reproducible build script and CI.

## 1.0.0

- Fullscreen fill for ultrawide screens: Smart fill, Fill screen, Stretch, Off.
- Max zoom limit, optional windowed mode, <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> shortcut.
