/**
 * Content script (isolated world): fills the screen with the YouTube video.
 *
 * In fullscreen (or always, if enabled) it forces the <video> to cover the
 * player box with `object-fit: contain`, then scales it so the picture fills
 * the screen. "Smart" mode also detects black bars burned into the video
 * frame and zooms past them.
 *
 * Depends on src/shared/settings.js (global `Reframer`).
 */
(() => {
  'use strict';

  const { MODES, MODE_LABELS, DEFAULTS, QUALITY_ATTR } = globalThis.Reframer;

  const ACTIVE_CLASS = 'reframer-on';
  const TOAST_CLASS = 'reframer-toast';
  const VIDEO_SELECTOR = '.html5-video-player video.html5-main-video, .html5-video-player video';

  /**
   * Bar detection tuning. Real letterbox bars are pure black, symmetric, end
   * at a sharp edge into the picture, and never change during a video. Dark
   * scenes fail at least one of those tests, so they are ignored instead of
   * being mistaken for bars.
   */
  const DETECT = Object.freeze({
    intervalMs: 1500,
    sampleWidth: 192, // px; frame is downscaled to this width before scanning
    blackLuma: 28, // 0–255; pixels darker than this count as "black"
    barMaxBright: 0.02, // a bar row/column may have up to 2% non-black pixels
    edgeMinBright: 0.3, // the first picture row/column must be ≥30% non-black
    maxBarFraction: 0.2, // a bar thicker than 20% of the frame per side is not a bar
    noiseBarPx: 1, // bars this thin are compression noise
    agreeingSamples: 3, // consecutive confident samples that must agree
    agreeTolerancePx: 2, // how far those samples may differ
  });

  const FULLSCREEN_SETTLE_MS = [50, 400]; // re-measure after YouTube resizes
  const NAVIGATE_SETTLE_MS = 300;
  const TOAST_MS = 1600;

  const state = {
    settings: { ...DEFAULTS },
    /** @type {HTMLVideoElement | null} */
    video: null,
    /** Recent confident bar measurements per axis, as fractions of the frame (one side). */
    barSamples: { x: [], y: [] },
    detectTimer: 0,
    /** Set when the frame can't be read (tainted canvas); smart falls back to fill. */
    canvasBlocked: false,
    toastTimer: 0,
  };

  /** @type {CanvasRenderingContext2D | null} */
  let sampleCtx = null;

  // ---------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------

  function onSettingsChanged() {
    document.documentElement.setAttribute(QUALITY_ATTR, state.settings.quality || 'off');
    update();
  }

  globalThis.Reframer.load().then((stored) => {
    state.settings = { ...DEFAULTS, ...stored };
    onSettingsChanged();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    for (const [key, { newValue }] of Object.entries(changes)) state.settings[key] = newValue;
    onSettingsChanged();
  });

  // ---------------------------------------------------------------------------
  // DOM helpers
  // ---------------------------------------------------------------------------

  const findVideo = () => document.querySelector(VIDEO_SELECTOR);
  const getPlayer = () => state.video?.closest('.html5-video-player') ?? null;

  function shouldBeActive() {
    const { mode, alsoWindowed } = state.settings;
    if (mode === 'off' || !state.video?.videoWidth) return false;
    return Boolean(document.fullscreenElement) || alsoWindowed;
  }

  // ---------------------------------------------------------------------------
  // Black bar detection
  // ---------------------------------------------------------------------------

  /**
   * Grab the current frame at low resolution.
   * @returns {{data: Uint8ClampedArray, width: number, height: number} | null}
   */
  function grabFrame() {
    const { video } = state;
    if (state.canvasBlocked || !video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return null;
    }
    const width = DETECT.sampleWidth;
    const height = Math.max(2, Math.round((width * video.videoHeight) / video.videoWidth));

    if (!sampleCtx) {
      sampleCtx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    }
    sampleCtx.canvas.width = width;
    sampleCtx.canvas.height = height;
    try {
      sampleCtx.drawImage(video, 0, 0, width, height);
      return { data: sampleCtx.getImageData(0, 0, width, height).data, width, height };
    } catch {
      state.canvasBlocked = true; // cross-origin frame: can't inspect pixels
      return null;
    }
  }

  /**
   * Measure black bars in the current frame.
   * @returns {{x: number | null, y: number | null} | null} bar thickness per
   *   side as a fraction of the frame, or null on an axis with no confident
   *   reading (e.g. a dark scene).
   */
  function measureBars() {
    const frame = grabFrame();
    if (!frame) return null;
    const { data, width, height } = frame;

    const isBright = (x, y) => {
      const i = (y * width + x) * 4;
      return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] > DETECT.blackLuma;
    };
    const rowBrightness = (y) => {
      let bright = 0;
      for (let x = 0; x < width; x++) if (isBright(x, y)) bright++;
      return bright / width;
    };
    const columnBrightness = (x) => {
      let bright = 0;
      for (let y = 0; y < height; y++) if (isBright(x, y)) bright++;
      return bright / height;
    };

    return {
      y: measureAxis(height, rowBrightness),
      x: measureAxis(width, columnBrightness),
    };
  }

  /**
   * Bar thickness along one axis, or null if the reading isn't trustworthy.
   * @param {number} size frame size along the axis, in sample pixels
   * @param {(index: number) => number} brightness share of non-black pixels in a line
   */
  function measureAxis(size, brightness) {
    const maxBar = Math.floor(size * DETECT.maxBarFraction);
    const scan = (from, step) => {
      let bar = 0;
      while (bar <= maxBar && brightness(from + step * bar) <= DETECT.barMaxBright) bar++;
      return bar;
    };
    const start = scan(0, 1);
    const end = scan(size - 1, -1);

    // Thicker than any real bar: dark content, not a letterbox.
    if (start > maxBar || end > maxBar) return null;

    const bar = Math.min(start, end); // centred zoom: trust the smaller side
    if (bar <= DETECT.noiseBarPx) return 0;

    // Bars end in a sharp edge into the picture on both sides.
    const sharpEdge =
      brightness(start) >= DETECT.edgeMinBright && brightness(size - 1 - end) >= DETECT.edgeMinBright;
    return sharpEdge ? bar / size : null;
  }

  /**
   * Bar size to crop on one axis: only once the last few confident samples
   * agree, and then the smallest of them (never over-crop).
   */
  function stableBar(samples, sizePx) {
    if (samples.length < DETECT.agreeingSamples) return 0;
    const recent = samples.slice(-DETECT.agreeingSamples);
    const spreadPx = (Math.max(...recent) - Math.min(...recent)) * sizePx;
    return spreadPx <= DETECT.agreeTolerancePx ? Math.min(...recent) : 0;
  }

  /** Picture area inside the frame, as fractions of the frame. */
  function stableContentBox() {
    const { videoWidth, videoHeight } = state.video;
    const sampleHeight = (DETECT.sampleWidth * videoHeight) / videoWidth;
    return {
      w: 1 - 2 * stableBar(state.barSamples.x, DETECT.sampleWidth),
      h: 1 - 2 * stableBar(state.barSamples.y, sampleHeight),
    };
  }

  function resetBars() {
    state.barSamples = { x: [], y: [] };
  }

  function sampleBars() {
    const bars = measureBars();
    if (!bars) return;
    for (const axis of ['x', 'y']) {
      if (bars[axis] === null) continue;
      const samples = state.barSamples[axis];
      samples.push(bars[axis]);
      if (samples.length > DETECT.agreeingSamples) samples.shift();
    }
    applyScale();
  }

  function startDetecting() {
    if (state.detectTimer) return;
    sampleBars();
    state.detectTimer = setInterval(sampleBars, DETECT.intervalMs);
  }

  function stopDetecting() {
    clearInterval(state.detectTimer);
    state.detectTimer = 0;
  }

  // ---------------------------------------------------------------------------
  // Scaling
  // ---------------------------------------------------------------------------

  /** Compute the zoom needed to fill the player and publish it as CSS variables. */
  function applyScale() {
    const player = getPlayer();
    if (!player || !shouldBeActive()) return;

    const { mode, maxZoom } = state.settings;
    const { videoWidth, videoHeight } = state.video;
    const playerWidth = player.clientWidth;
    const playerHeight = player.clientHeight;
    if (!playerWidth || !playerHeight || !videoWidth || !videoHeight) return;

    // Size of the picture as rendered by `object-fit: contain`.
    const fit = Math.min(playerWidth / videoWidth, playerHeight / videoHeight);
    const box = mode === 'smart' && !state.canvasBlocked ? stableContentBox() : { w: 1, h: 1 };
    const contentWidth = videoWidth * fit * box.w;
    const contentHeight = videoHeight * fit * box.h;

    let scaleX = playerWidth / contentWidth;
    let scaleY = playerHeight / contentHeight;
    if (mode !== 'stretch') scaleX = scaleY = Math.max(scaleX, scaleY);

    const limit = Number(maxZoom) || DEFAULTS.maxZoom;
    const clamp = (value) => Math.min(Math.max(value, 1), limit);

    const root = document.documentElement;
    root.style.setProperty('--reframer-sx', clamp(scaleX).toFixed(4));
    root.style.setProperty('--reframer-sy', clamp(scaleY).toFixed(4));
  }

  function clearScale() {
    const root = document.documentElement;
    root.style.removeProperty('--reframer-sx');
    root.style.removeProperty('--reframer-sy');
  }

  // ---------------------------------------------------------------------------
  // Main update loop
  // ---------------------------------------------------------------------------

  function trackVideo() {
    const video = findVideo();
    if (video === state.video) return;
    state.video?.removeEventListener('loadedmetadata', onVideoChanged);
    state.video = video;
    resetBars();
    state.video?.addEventListener('loadedmetadata', onVideoChanged);
  }

  function update() {
    trackVideo();
    const active = shouldBeActive();
    document.documentElement.classList.toggle(ACTIVE_CLASS, active);

    if (!active) {
      stopDetecting();
      clearScale();
      return;
    }
    applyScale();
    if (state.settings.mode === 'smart') startDetecting();
    else stopDetecting();
  }

  function onVideoChanged() {
    resetBars();
    update();
  }

  // ---------------------------------------------------------------------------
  // Toast + keyboard shortcut (Alt+Shift+F cycles fill modes)
  // ---------------------------------------------------------------------------

  function showToast(message) {
    const host = getPlayer() ?? document.body;
    let toast = host.querySelector(`:scope > .${TOAST_CLASS}`);
    if (!toast) {
      toast = document.createElement('div');
      toast.className = TOAST_CLASS;
      host.appendChild(toast);
    }
    toast.textContent = `Reframer: ${message}`;
    toast.classList.add('is-visible');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.remove('is-visible'), TOAST_MS);
  }

  function isTypingTarget(target) {
    return target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? '');
  }

  function onKeyDown(event) {
    if (!(event.altKey && event.shiftKey && event.code === 'KeyF')) return;
    if (isTypingTarget(event.target)) return;
    event.preventDefault();
    event.stopPropagation();

    const next = MODES[(MODES.indexOf(state.settings.mode) + 1) % MODES.length];
    globalThis.Reframer.save({ mode: next });
    showToast(MODE_LABELS[next]);
  }

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------

  document.addEventListener('keydown', onKeyDown, true);

  document.addEventListener('fullscreenchange', () => {
    for (const delay of FULLSCREEN_SETTLE_MS) setTimeout(update, delay);
  });

  window.addEventListener('resize', applyScale);

  // YouTube is a single-page app: the <video> can be replaced on navigation.
  window.addEventListener('yt-navigate-finish', () => setTimeout(update, NAVIGATE_SETTLE_MS));

  let mutationQueued = false;
  new MutationObserver(() => {
    if (mutationQueued) return;
    mutationQueued = true;
    requestAnimationFrame(() => {
      mutationQueued = false;
      if (findVideo() !== state.video) update();
    });
  }).observe(document.documentElement, { childList: true, subtree: true });

  update();
})();
