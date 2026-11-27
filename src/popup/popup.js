/**
 * Popup: reads and writes settings. Content scripts pick up changes through
 * `chrome.storage.onChanged`, so nothing is sent to tabs directly.
 *
 * Depends on src/shared/settings.js (global `Reframer`).
 */
(() => {
  'use strict';

  const { load, save } = globalThis.Reframer;

  const modeInputs = document.querySelectorAll('input[name="mode"]');
  const maxZoom = document.getElementById('maxZoom');
  const maxZoomValue = document.getElementById('maxZoomValue');
  const alsoWindowed = document.getElementById('alsoWindowed');
  const quality = document.getElementById('quality');

  const formatZoom = (value) => `${Number(value).toFixed(2)}×`;

  load().then((stored) => {
    for (const input of modeInputs) input.checked = input.value === stored.mode;
    maxZoom.value = stored.maxZoom;
    maxZoomValue.textContent = formatZoom(stored.maxZoom);
    alsoWindowed.checked = stored.alsoWindowed;
    quality.value = stored.quality;
  });

  for (const input of modeInputs) {
    input.addEventListener('change', () => save({ mode: input.value }));
  }

  maxZoom.addEventListener('input', () => {
    maxZoomValue.textContent = formatZoom(maxZoom.value);
    save({ maxZoom: Number(maxZoom.value) });
  });

  alsoWindowed.addEventListener('change', () => save({ alsoWindowed: alsoWindowed.checked }));
  quality.addEventListener('change', () => save({ quality: quality.value }));
})();
