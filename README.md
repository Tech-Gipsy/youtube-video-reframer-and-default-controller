<div align="center">

<img src="src/icons/icon128.png" width="96" alt="YouTube Video Reframer icon" />

# YouTube Video Reframer & Default Controller

**Remove black bars on ultrawide monitors and auto-select the highest video quality on YouTube.**

A free, open-source Chrome extension that makes YouTube fullscreen **fill your 21:9 or 32:9 ultrawide screen**:
it zooms past letterbox and pillarbox bars, including the black bars _burned into_ the video,
and it sets your **default video quality** (4K, 1440p, 1080p…) automatically.

[![Download latest release](https://img.shields.io/github/v/release/Tech-Gipsy/youtube-video-reframer-and-default-controller?label=download&style=for-the-badge)](https://github.com/Tech-Gipsy/youtube-video-reframer-and-default-controller/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)](LICENSE)
![Manifest V3](https://img.shields.io/badge/manifest-v3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)

</div>

---

## The problem

On an ultrawide monitor (2560×1080, 3440×1440, 5120×1440…), YouTube fullscreen shows a
16:9 video in the middle of a 21:9 screen, with **black bars on the left and right**. Many films and
music videos are also uploaded with **black bars baked into the picture**, so you get bars on
**all four sides**: a small "black box" around the video.

YouTube has no "zoom to fill" or "crop to fit" option, and no setting to **always play in the highest quality**.
This extension adds both.

## Features

- **Smart fill:** detects black bars burned into the video and zooms just enough to fill the screen.
  Dark scenes are not mistaken for bars.
- **Fill screen:** zoom to fill the screen without distortion (crops the edges, like `object-fit: cover`).
- **Stretch:** fill the screen without cropping (distorts the aspect ratio).
- **Max zoom limit:** never zoom in further than you allow (1.1× to 2.5×).
- **Fullscreen only by default:** normal 16:9 screens and the regular page are left alone.
- **Default video quality:** always play at the highest available quality, or cap it at
  2160p (4K), 1440p, 1080p, 720p or 480p. Applied once per video, so a manual change in YouTube's menu still sticks.
- **Keyboard shortcut:** <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>F</kbd> cycles fill modes while watching.
- Works on youtube.com watch pages, Shorts, YouTube Music and embedded YouTube players.
- **Private:** no tracking, no network requests, one permission (`storage`).

## Install

### From GitHub (2 minutes)

1. Download **`youtube-video-reframer-vX.Y.Z.zip`** from the
   [latest release](https://github.com/Tech-Gipsy/youtube-video-reframer-and-default-controller/releases/latest).
2. Unzip it to a folder you'll keep (Chrome loads the extension from there).
3. Open `chrome://extensions` and turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the unzipped folder.
5. Pin the extension and open a YouTube video in fullscreen.

Works in Chrome 111+, Microsoft Edge, Brave, Opera, Vivaldi and other Chromium browsers.

> **About the `.crx` file:** each release also includes a `.crx` signed with the BunRoo key, plus
> `SHA256SUMS.txt`. Chrome on Windows and macOS refuses to install `.crx` files from outside the
> Chrome Web Store, so use the `.zip` above. The `.crx` is for verification, Linux and managed/enterprise installs.
> The signed extension ID is `mgmeekkhidfimnniggchdncijlonfnfl`.

## Usage

Click the toolbar icon to choose:

| Setting                     | What it does                                                                   |
| --------------------------- | ------------------------------------------------------------------------------ |
| **Smart fill**              | Fills the screen and removes black bars baked into the video. Default          |
| **Fill screen**             | Zooms to fill, crops the edges, no distortion                                  |
| **Stretch**                 | Fills without cropping; the picture is distorted                               |
| **Off**                     | YouTube's normal behaviour                                                     |
| **Max zoom**                | Upper limit for the zoom (default 1.5×)                                        |
| **Also outside fullscreen** | Apply the fill in the normal and theatre player too                            |
| **Default video quality**   | Highest available, a cap (4K / 1440p / 1080p / 720p / 480p), or YouTube's auto |

Settings sync across your Chrome profile.

## How it works

- **Fill:** in fullscreen the extension sizes YouTube's `<video>` to the player with `object-fit: contain`,
  then applies a CSS `scale()` so the picture covers the screen. Nothing is re-encoded and no frames leave your browser.
- **Bar detection (Smart fill):** every 1.5 s, a 192 px-wide copy of the current frame is checked for
  rows and columns that are pure black. A bar only counts if it is symmetric, thinner than 20% of the frame,
  ends in a sharp edge into the picture, and is the same across 3 samples in a row. That is how night scenes
  and fades are told apart from real letterboxing.
- **Quality:** a small page script calls YouTube's own player API (`setPlaybackQualityRange`) once per video.

## FAQ

**How do I remove black bars from YouTube on an ultrawide monitor?**
Install this extension and go fullscreen. Smart fill zooms the video to fill your 21:9 or 32:9 screen automatically.

**Can I make YouTube always play in 4K / 1080p / the highest quality?**
Yes. Set **Default video quality** to "Highest available", or to a cap such as "Up to 1080p" to save bandwidth.

**Will it crop part of the picture?**
Fill and Smart fill crop whatever doesn't fit the screen's shape. Smart fill only crops away black bars where it can,
and **Max zoom** limits how much is ever cut off. Use **Stretch** if you'd rather distort than crop.

**Does it work on Netflix, Prime Video or Twitch?**
Not yet; it is YouTube-only for now.

**Is my data collected?**
No. See [PRIVACY.md](PRIVACY.md).

## Development

```bash
npm install
npm run check   # ESLint + Prettier
npm run build   # dist/youtube-video-reframer-vX.Y.Z.zip + SHA256SUMS.txt
```

For development, load `src/` with **Load unpacked**. Set `REFRAMER_KEY=/path/to/key.pem` to also produce a signed `.crx`.
See [CONTRIBUTING.md](CONTRIBUTING.md) for the code standards.

```
src/
├── manifest.json
├── shared/settings.js   # settings schema + defaults (single source of truth)
├── content/fill.js      # fullscreen fill + black-bar detection (isolated world)
├── content/fill.css
├── page/quality.js      # default quality via YouTube's player API (page world)
├── popup/               # toolbar popup
└── icons/
```

## License

[MIT](LICENSE) © BunRoo

Made by **[BunRoo](https://bunroo.com)**. Not affiliated with or endorsed by YouTube or Google.

<sub>Keywords: youtube ultrawide fix, remove black bars youtube, 21:9 youtube fullscreen, 32:9 super ultrawide,
youtube zoom to fill, youtube crop video, youtube aspect ratio extension, letterbox remover, pillarbox,
ultrawide video chrome extension, youtube auto quality, youtube always 4k, youtube default quality 1080p,
youtube auto hd, chrome extension manifest v3.</sub>
