/**
 * Shared settings schema for YouTube Video Reframer.
 *
 * Loaded by the content script and the popup (both have `chrome.storage`).
 * Exposes a single global, `Reframer`, so there is one source of truth for
 * defaults, mode names and the page <-> extension bridge attribute.
 */
(() => {
  'use strict';

  const DEFAULTS = Object.freeze({
    /** @type {'smart' | 'fill' | 'stretch' | 'off'} */
    mode: 'smart',
    /** Upper bound for the zoom factor applied to the video. */
    maxZoom: 1.5,
    /** Apply the fill outside fullscreen too. */
    alsoWindowed: false,
    /** Preferred quality: 'max', a YouTube level such as 'hd1080', or 'off'. */
    quality: 'max',
  });

  globalThis.Reframer = Object.freeze({
    /** Fill modes, in the order the keyboard shortcut cycles through them. */
    MODES: Object.freeze(['smart', 'fill', 'stretch', 'off']),

    MODE_LABELS: Object.freeze({
      smart: 'Smart fill (removes burned-in bars)',
      fill: 'Fill screen (crop)',
      stretch: 'Stretch',
      off: 'Off',
    }),

    /** Default user settings. Keys are stored in `chrome.storage.sync`. */
    DEFAULTS,

    /**
     * `<html>` data attribute the content script writes and the MAIN-world
     * quality script reads (the page world has no `chrome.storage`).
     * Must match QUALITY_ATTR in src/page/quality.js.
     */
    QUALITY_ATTR: 'data-reframer-quality',

    /** Read all settings, filled in with defaults. */
    load: () => chrome.storage.sync.get(DEFAULTS),

    /** Persist a partial settings object. */
    save: (partial) => chrome.storage.sync.set(partial),
  });
})();
