# YT Studio Addict — Viral Shorts Generator (9:16)

A self-contained **motion-graphics engine** that programmatically produces a complete
vertical (1080×1920) YouTube Short for the creator-coaching niche — Hormozi-style
burned-in captions, kinetic typography, dynamic zooms / shakes / glitches, a film-grain
+ vignette creator look, a retention progress bar, and **synthesized sound design**
(impacts, whooshes, glitches, heartbeat, cinematic riser, music bed).

Everything is drawn on an HTML5 canvas from a single timeline, so the whole edit stays
**perfectly in sync** and is easy to retune. Total runtime: **33.6s** (inside the 30–35s target).

> The script is the Hinglish "stop checking YT Studio" coaching reel. All visuals are
> vector/canvas motion graphics (no stock footage), which is the common, shippable
> "text + motion graphics" Shorts style.

## Watch it now (no setup)

Open `preview/yt-studio-addict-short_preview.mp4` — a real rendered MP4 of the full edit
(visuals only; add your voiceover via the export flow below).

## Run / preview in the browser

1. Download the `shorts/` folder and open `index.html` in Chrome or Edge.
2. Press **Play** to preview with synthesized music + SFX.

## Export the final video (with your voiceover)

1. (Optional) **Load Voiceover** — drop in your recorded audio (MP3/WAV/M4A).
   Trim/pad it to ~33.6s for the tightest sync (the UI tells you the delta).
2. Click **Record & Export**. The full edit renders in real time.
3. A `.webm` downloads automatically (video + mixed audio).
4. Convert to MP4 if needed:
   ```
   ffmpeg -i yt-studio-addict-short_1080x1920.webm -c:v libx264 -pix_fmt yuv420p short.mp4
   ```

Export uses `canvas.captureStream()` + the Web Audio master mix via `MediaRecorder`
(best support in Chrome/Edge).

## Headless render (optional, for CI / quick previews)

```
npm install
npm run validate   # checks the timeline (no gaps/overlaps, 30–35s, keywords present)
npm run frames     # renders one PNG per scene + a full 30fps error pass
npm run render     # renders preview/yt-studio-addict-short_preview.mp4 (silent)
```

## How it fits together

| File | Responsibility |
|------|----------------|
| `index.html` / `css/style.css` | UI shell + 9:16 canvas + controls |
| `js/captions.js` | **The timeline** — scenes, caption beats (with keyword highlights), audio cues |
| `js/effects.js` | Easing, zoom/shake/glitch, backgrounds, the heavy text helper |
| `js/scenes.js` | The 12 scene renderers + the Hormozi caption renderer |
| `js/audio.js` | Web Audio sound-design engine + music bed + voiceover mixing |
| `js/engine.js` | Master clock, render loop, cue scheduler, grain/vignette/progress bar |
| `js/app.js` | Buttons, voiceover loading, Record & Export (`MediaRecorder`) |
| `scripts/*` | Headless validation + MP4 rendering |

### Scene map (matches the brief)

`hook` → `quit (90%)` → `luck (≠)` → `save` → `addict (DATA ADDICT)` → `top2 (giant 2)`
→ `analyse` → `wait24 (countdown)` → `algorithm (neural net)` → `panic (heartbeat/ECG)`
→ `rule (UPLOAD → FORGET → IMPROVE kinetic)` → `cta (angry algorithm + subscribe)`.

## Retune the edit

Open `js/captions.js`:
- Change any `t0/t1` to re-time scenes — the engine re-syncs everything automatically.
- Caption beats use `L(t0, t1, "WORD", ["KEYWORD","y"])` — `'y'`=yellow, `'r'`=red highlight.
- `audioCues` is a list of `{ t, type }` mapped to synths in `audio.js`.

Captions are **Montserrat ExtraBold**, white with a black stroke, keywords boxed in
yellow/red, sized to fill ~28% of the width — adjust in `drawCaption()` in `scenes.js`.

## Caveats

- Real B-roll/stock footage and licensed music are **not** included (those need filming
  or licensing). This is the programmatic motion-graphics version.
- Export is browser-based; for guaranteed results use Chrome/Edge.
