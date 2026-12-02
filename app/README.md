# Starcut

Give a photo a film look, then turn it into a cut-paper card: shapes (stars, hearts, polka dots…) are cut out of the photo and laid on paper with a soft shadow.

Everything runs in the browser. Photos are never uploaded.

## Features

- **37 generated frames** in seven categories:
  - **Stars:** star swarm, spiral, ring, orbit, rows, sprinkle, shooting stars, two galaxies, stars & snowflakes, star confetti, one star.
  - **Words:** your own typed words (with a 🎲 random-slang button), plus cut-out slang such as Stu(dying), Ew., main character energy, delulu is the solulu, touch grass and slay.
  - **Pixel:** spiral, flower and heart pixel art with pixel sparkles.
  - **Hearts:** heart swarm, heart trail, one heart.
  - **Nature:** bird flock, falling leaves, daisies, moon & stars.
  - **Shapes:** sparkle burst, polka dots, confetti.
  - **Stamps:** portrait, landscape and square.

  Each frame has three styles (1 · 2 · 3).
- **Cut-out cards**: the shapes are cut out of your photo and placed on paper with a flat-to-deep shadow, while the photo half shows the same shapes in a frame colour (or none). Layouts are top, below, left, right and no paper.
- **Realign**: drag the pattern over the photo, and pinch or scroll to resize it. It snaps to the centre, and "reset position" puts it back.
- **Slider puzzle**: cut the photo into a 4 × 3, 3 × 4, 3 × 3, 4 × 4 or 5 × 5 grid with a blank tile. Drag a tile onto another, or tap two, to swap them with an animation. You can shuffle into a solvable scramble, reset the tiles, and save the result.
- **Paper**: crumpled, linen, recycled, dot grid, graph, smooth or one of six scanned textures, in many colours.
- **Words**: a caption in 23 fonts and many colours.
- **Film look**: 7 presets plus exposure, contrast, highlights, shadows, warmth, tint, saturation, fade, glow, grain and vignette. The look, paper and words panels show a live preview while you edit.
- **Crop**: 4:5, 1:1, 3:4, 8:5, 9:16 or original, with zoom and flip.
- **Themes**: paper (cream), white and blue.
- **Files**: JPEG, PNG, WebP and HEIC in; full-resolution JPEG/PNG out, plus the share sheet on phones. Fonts are bundled, nothing is uploaded, and it works offline once loaded.

## Develop

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## Deploy

It's a static Vite site. On Vercel, import the repo with the root directory set to `app/` and the defaults work. You can also run `npx vercel` from this folder.

## Code map

- `src/lib/look.ts`: colour pipeline (per-channel curves, split toning, glow, grain, vignette)
- `src/lib/patterns.ts`: the frame catalogue (generated patterns and shape outlines)
- `src/lib/paper.ts`: paper textures
- `src/lib/palette.ts`: colour swatches
- `src/components/sheets.tsx`: frame, paper, text, look and crop sheets
- `src/lib/card.ts`: crop, layouts, captions and card composition
- `src/lib/puzzle.ts`: slider puzzle (shuffle, swaps, drawing and animation frames)
- `src/components/JellyRadio.tsx`: springy button groups (from React Bits)
- `src/lib/load.ts`: decoding (including HEIC) and downscaling
- `src/App.tsx`: UI
