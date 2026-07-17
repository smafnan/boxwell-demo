# boxwell — demo

A fictional employee-gifting brand, built as a **portfolio / demo** piece:
personalized gift boxes for remote teams, with a scroll-driven particle "unwrap"
hero, stacking stats, an occasions orbit, an automation flow, an EN/DE language
toggle, and a fully responsive nav.

> **Note:** "boxwell" is not a real company. All copy, product names, imagery,
> and links are placeholder/demo content. Images are self-contained inline SVG
> placeholders — no external assets.

## Pages

- **`index.html`** — Home. Standalone build, motion driven by `fx.js` (no framework).
- `Boxes` / `Automation` / `Contact` — additional pages.
- `fx.js` — motion engine (particle gift box, confetti, scroll choreography).

## Local preview

Serve over HTTP (the page uses `import('./fx.js')`):

```bash
python3 -m http.server 8000
# open http://localhost:8000/index.html
```

## Deploy

Static site — Netlify serves the repo root, no build step (see `netlify.toml`).
