# PLAN

Working notes for turning `SPEC.md` into an implementation.
`SPEC.md` stays authoritative for behavior; this file is scratch space + decisions.

## Overall assessment
- The concept is coherent and implementable. The core loop — size-aware emojis that
  appear/disappear at a density-dependent rate, never overlap, and are placed in
  sparse areas — is a well-defined simulation. No contradictions in the spec.
- The spec fixes the *what* but leaves the *how* (functional forms, algorithms,
  assets) open. All of those were resolved in the decisions below.

## Status
- Built: `tools/build-reference.mjs` (zero-dep cmap reader + CLDR join) → `emoji-reference.html`
  + `data/emoji.json` (1400 single-codepoint emojis, 9 groups).
- Built: `index.html` (the document). Simulation verified headlessly; both pages verified
  visually via headless Chrome.
- Gotcha fixed: `U+FE0F` makes the browser fall back to the system **colour** emoji font,
  defeating the monochrome look. Store/display the base codepoint only (the app also strips
  `U+FE0F` defensively). `font-variant-emoji: text` does not help.
- Model note: disappearance is per-emoji, so appearance must scale too — the tick runs
  `spawnAttempts` (derived from stableDensity × area ÷ avg emoji area) attempts, otherwise
  the population stalls far below the stable density.
- Behaviour note: because placement picks the sparsest of N candidates, the realised average
  fill runs ~1.5× stableDensity (sparse regions settle at `s`, denser ones above). Fewer
  `placementCandidates` reduces the overshoot but spreads placements less evenly.
- Defaults (`stableDensity` 0.22, `placementCandidates` 16, steepness 20, rates 0.08)
  confirmed visually and kept.
- Deployment: WebViewScreenSaver installed + pre-seeded with `file:///Users/shn/Code/others/notorious/index.html`
  (time −1); Plash loads the repo folder (see `AGENTS.md` → Deployment). User selects both in System Settings.
- TODO: confirm the screensaver renders the page (font access + local file read) on first run.

## Decisions
- **Q1 Rendering**: **installed** Noto Emoji (monochrome) variable font glyphs at
  `font-weight: 600` (semibold), rendered as text and tinted via CSS `color`. Positions,
  size and rotation via CSS transforms; fade via opacity. Not bundled — renders only
  where the font is installed (this Mac).
- **Q2 Reference page**: enumerate the installed font's glyphs for the set; names/Unicode
  points from CLDR. Lists exactly what will render.
- **Q3 Density**: local covered-area fraction — sum of emoji areas within a
  neighborhood radius ÷ neighborhood area; radius configurable.
- **Q4 Probabilities**: logistic sigmoid — appear ∝ sigmoid(k·(s−d)),
  disappear ∝ sigmoid(k·(d−s)); equal at d=s; one configurable steepness k.
- **Q5 Placement**: best of N random candidates — sample N positions (and size/angle),
  take the lowest-density non-overlapping one; N configurable.
- **Q6 Timing**: fixed simulation tick. Each tick, attempt a spawn at a sampled candidate
  with p = sigmoid(k(s−d)) at that point, and independently fade out each existing emoji
  with p = sigmoid(k(d−s)) at its location. Per-emoji "frequency" is a rate multiplier.
- **Q7 Overlap**: rotated bounding boxes (from glyph size + angle); intersections forbidden.
- **Q8 Fade/presence**: emoji counts for density and overlap from spawn until its fade-out
  finishes; fade via CSS opacity.
- **Q9 Configuration**: one JS config object literal near the top of the HTML; edit + reload.
- **Q10 Distributions**: single "normality" knob per quantity (0 = uniform, 1 ≈ normal),
  mapped internally to a Beta (or truncated normal) over the configured bounds.
- **Q11 Performance**: configurable hard cap on concurrent emojis; target 60fps.
- **Q12 Wallpaper/screensaver**: one document for both; pause when hidden
  (Page Visibility) and honour prefers-reduced-motion.
- **Q13 Reproducibility**: seedable PRNG (default random seed); same seed + config
  reproduces a run.
- **Q14 Generator**: dev-only Node script reads the font's cmap + vendored CLDR names and
  writes a committed `emoji-reference.html`. The app itself stays build-free.

## Proposed file layout
```
index.html                 # the document (wallpaper + screensaver), self-contained + config
emoji-reference.html       # generated: all font glyphs with names + codepoints
assets/NotoEmoji-*.ttf     # bundled monochrome font (subset if size matters)
tools/build-reference.mjs  # dev-only generator
SPEC.md  PLAN.md  AGENTS.md
```
The app is build-free; only the reference generator is a tool.

## Still to pin down (minor, defaults fine)
- Retina/devicePixelRatio handling and viewport-resize behaviour.
- Exact bundled font file/version; whether to subset it.
- Concrete default values for k, stable density s, neighborhood radius, N, cap, tick rate.

## Next steps
1. Vendor the font + CLDR data, write `tools/build-reference.mjs`.
2. Build `index.html`: config object, PRNG, tick loop, density, placement, overlap, fades.
3. Preview in a plain browser first; then wire up Plash/WVSS (verify how each loads a
   local file before assuming an API).
