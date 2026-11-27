/**
 * Page script (MAIN world): applies the preferred video quality.
 *
 * YouTube's player API (getAvailableQualityLevels, setPlaybackQualityRange…)
 * lives on the page's own objects, which the isolated content script can't
 * reach. This script runs in the page world; it has no `chrome.*` access, so
 * the preference is passed in via the <html data-reframer-quality> attribute
 * written by src/content/fill.js.
 */
(() => {
  'use strict';

  /** Must match Reframer.QUALITY_ATTR in src/shared/settings.js. */
  const QUALITY_ATTR = 'data-reframer-quality';

  /** YouTube quality levels, highest first. */
  const LEVELS = Object.freeze([
    'highres',
    'hd2880',
    'hd2160',
    'hd1440',
    'hd1080',
    'hd720',
    'large',
    'medium',
    'small',
    'tiny',
  ]);

  const POLL_MS = 1000;
  const NAVIGATE_SETTLE_MS = 300;
  const LOADED_SETTLE_MS = 100;

  const root = document.documentElement;

  /**
   * Last "videoId|preference" applied per player, so quality is set once per
   * video and a manual change in YouTube's menu is respected afterwards.
   * @type {WeakMap<Element, string>}
   */
  const appliedTo = new WeakMap();

  const getPreference = () => root.getAttribute(QUALITY_ATTR) || 'off';
  const rank = (level) => LEVELS.indexOf(level);

  /**
   * Choose the level to request.
   * @param {string[]} available levels reported by the player
   * @param {string} preference 'max' or a level used as a ceiling
   * @returns {string | null}
   */
  function chooseLevel(available, preference) {
    const known = available.filter((level) => rank(level) !== -1).sort((a, b) => rank(a) - rank(b));
    if (!known.length) return null;
    if (preference === 'max') return known[0];
    const ceiling = rank(preference);
    return known.find((level) => rank(level) >= ceiling) ?? known[known.length - 1];
  }

  /** @param {any} player a `.html5-video-player` element with YouTube's API attached */
  function applyQuality(player) {
    const preference = getPreference();
    if (preference === 'off' || typeof player.getAvailableQualityLevels !== 'function') return;

    const videoId = player.getVideoData?.()?.video_id;
    if (!videoId) return;
    const key = `${videoId}|${preference}`;
    if (appliedTo.get(player) === key) return;

    const level = chooseLevel(player.getAvailableQualityLevels() ?? [], preference);
    if (!level) return; // levels not loaded yet; the next poll retries

    try {
      player.setPlaybackQualityRange?.(level, level);
      player.setPlaybackQuality?.(level);
    } catch {
      return; // player not ready; retry on next poll
    }

    // Ads report their own levels: only mark done once the real video took it.
    const current = player.getPlaybackQuality?.() ?? level;
    const isAd = player.classList.contains('ad-showing');
    if (!isAd && (current === level || current === 'unknown')) appliedTo.set(player, key);
  }

  function applyToAllPlayers() {
    if (getPreference() === 'off') return;
    document.querySelectorAll('.html5-video-player').forEach(applyQuality);
  }

  // Light polling covers SPA navigation, ads ending, Shorts swipes and embeds.
  setInterval(applyToAllPlayers, POLL_MS);
  window.addEventListener('yt-navigate-finish', () => setTimeout(applyToAllPlayers, NAVIGATE_SETTLE_MS));
  document.addEventListener('loadeddata', () => setTimeout(applyToAllPlayers, LOADED_SETTLE_MS), true);

  // Preference changed in the popup: re-apply to the current video.
  // (A WeakMap can't be cleared, but the key includes the preference.)
  new MutationObserver(applyToAllPlayers).observe(root, {
    attributes: true,
    attributeFilter: [QUALITY_ATTR],
  });
})();
