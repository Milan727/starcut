<h1 align="center">✦ Starcut</h1>

<p align="center">
  Give your photos a film look and cut stars, slang and pixel art out of them, onto paper.<br>
  Or turn your photo into a slider puzzle.
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white">
  <img alt="Runs in the browser" src="https://img.shields.io/badge/runs%20100%25-in%20the%20browser-f4d86b">
</p>

<p align="center">
  <img src="docs/frames.png" alt="Eight Starcut cards: a star swarm, 'Ew.', a pixel flower, a landscape stamp, 'I'm too sexy for all this stress.', a star spiral, a pixel spiral and a heart swarm. Each card shows the shapes cut out of the photo onto paper above, and the photo with the shapes in a frame colour below." width="100%">
</p>

## What it does

Pick a photo and Starcut makes a **cut-paper card** from it. The top half shows the shapes cut out of your photo, laid on paper with a soft shadow. The bottom half shows the photo with the same shapes drawn over it in a frame colour, so the two halves mirror each other.

Your photo never leaves your device. There's no server and no upload, and once the page has loaded it works offline.

## Features

### ✂️ 37 frames in 7 categories
| Category | Frames |
|---|---|
| **Stars** | star swarm, spiral, ring, orbit, rows, sprinkle, shooting stars, two galaxies, stars & snowflakes, star confetti, one star |
| **Words** | **your own words**, Stu(dying), Ew., I'M TOO SEXY FOR ALL THIS STRESS., main character energy, delulu is the solulu, it's giving, no thoughts, touch grass, slay |
| **Pixel** | pixel spiral, pixel flower, pixel heart |
| **Hearts** | heart swarm, heart trail, one heart |
| **Nature** | bird flock, falling leaves, daisies, moon & stars |
| **Shapes** | sparkle burst, polka dots, confetti |
| **Stamps** | portrait, landscape and square |

Every frame comes in three styles (**1 · 2 · 3**).

**Your words** cuts out whatever you type, in a bold, a script or a serif style. Press Enter for a new line (up to 4), and long phrases wrap on their own. Stuck for ideas? Tap 🎲 **Surprise me** for random slang. Drag the frame to move it and pinch or scroll to resize it. It snaps to the centre, and **reset position** puts it back where it started.

### 🧩 Slider puzzle
<img src="docs/puzzle.png" alt="The same photo as a solved 4 × 3 slider puzzle with a white blank tile, next to a shuffled version." width="100%">

- Cut the photo into a 4 × 3, 3 × 4, 3 × 3, 4 × 4 or 5 × 5 grid, with a blank tile in any colour (or none).
- **Drag a tile** and it follows your cursor. Drop it on another tile and the two swap with an animation. You can also tap two tiles to swap them.
- **Shuffle** slides the blank tile around, like a real puzzle, so every scramble can be solved.

### 🎞️ Film look
- 7 presets.
- Exposure, contrast, highlights, shadows, warmth, tint, saturation, fade, glow, grain and vignette.
- A **live preview** shows above the controls while you edit.

### 📄 Paper and words
- Crumpled, linen, recycled, dot grid, graph and smooth paper, plus six scanned textures, in many colours.
- A caption in 23 bundled fonts.
- Layouts with the paper on the top, bottom, left or right, or no paper at all.

### 🖼️ And the rest
- **Crop** to 4:5, 1:1, 3:4, 8:5, 9:16 or the original, with zoom and flip.
- Three themes: paper, white and blue.
- Opens JPEG, PNG, WebP and **HEIC** (iPhone) photos.
- Saves a full-resolution JPEG or PNG, or uses the share sheet on phones.
- Springy [JellyRadio](https://reactbits.dev) buttons throughout.

## Getting started

```sh
git clone https://github.com/Milan727/starcut.git
cd starcut/app
npm install
npm run dev        # → http://localhost:5173
```

| Script | What it does |
|---|---|
| `npm run dev` | Start the dev server with hot reload |
| `npm run build` | Type-check, then build a static site into `app/dist/` |
| `npm run preview` | Serve the built site locally |
| `npm run lint` | Lint with [oxlint](https://oxc.rs) |

## Deploy

Starcut is a static site, so any static host works. On **Vercel** or **Netlify**, import the repo with the root directory set to `app/`; the default Vite settings are correct.

## How it works

Everything is drawn on a `<canvas>`, with no image libraries:

- **Frames** are generated from a seed, so a frame and style always produce the same layout. Shapes are built with `Path2D` in units of the panel's short side, so they scale to any crop.
- **The cut-out** draws the pattern in black, then draws the photo over it using `source-in` compositing, so the photo only shows through the shapes.
- **Word frames** use `fillText` with bundled [Fontsource](https://fontsource.org) fonts. They shrink to fit when a phrase is wider than the panel.
- **The puzzle** repaints with `requestAnimationFrame` while a tile is dragged or gliding into place. The glide uses an ease-out curve.

| File | Role |
|---|---|
| `app/src/lib/patterns.ts` | Frame catalogue: generated layouts, shapes, words and pixel art |
| `app/src/lib/card.ts` | Crop, layouts, captions and card composition |
| `app/src/lib/puzzle.ts` | Slider puzzle: shuffling, swaps, hit-testing and drawing |
| `app/src/lib/look.ts` | Film look: curves, split toning, glow, grain and vignette |
| `app/src/lib/paper.ts` | Paper textures |
| `app/src/lib/load.ts` | Decoding (including HEIC) and downscaling |
| `app/src/components/` | Sheets, controls and JellyRadio |
| `app/src/App.tsx` | The editor |

## Credits

- Paper textures come from [ambientCG](https://ambientcg.com) (CC0). See [`app/public/paper/LICENSE.txt`](app/public/paper/LICENSE.txt).
- The JellyRadio buttons are adapted from [React Bits](https://reactbits.dev).
- Fonts are from [Fontsource](https://fontsource.org) and Google Fonts, under the SIL Open Font License.
- The sample images above use a made-up gradient sunset, not a real photo.
