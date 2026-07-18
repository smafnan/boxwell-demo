<div align="center">

# boxwell

**A motion-first landing site for a (fictional) employee-gifting brand.**

Scroll-driven particle animation, a hand-built canvas render engine, bilingual copy, and a
fully responsive interface — shipped as a dependency-free static site.

[![Live demo](https://img.shields.io/badge/Live_demo-boxwell--demo.netlify.app-e2543e?style=for-the-badge)](https://boxwell-demo.netlify.app)

[![HTML5](https://img.shields.io/badge/HTML5-persist-17131c?logo=html5&logoColor=white)](#)
[![CSS3](https://img.shields.io/badge/CSS3-custom-17131c?logo=css3&logoColor=white)](#)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES_Modules-17131c?logo=javascript&logoColor=white)](#)
[![Canvas](https://img.shields.io/badge/Canvas-2D-17131c?logo=htmlacademy&logoColor=white)](#)
[![Netlify](https://img.shields.io/badge/Netlify-deployed-17131c?logo=netlify&logoColor=white)](#)
[![No build step](https://img.shields.io/badge/build_step-none-3fb8a0)](#)

<br>

![Hero — particle gift box](docs/screenshots/01-hero.jpg)

</div>

---

## Overview

**boxwell** is a marketing site for a personalized employee-gifting company. The centerpiece is a
**scroll-choreographed hero**: a gift box rendered entirely from ~2,500 canvas particles that
untie their ribbon, open their flaps, tip toward the viewer, and burst into confetti as you scroll
— then dissolve to reveal the rest of the page.

The entire experience is built with **vanilla HTML, CSS, and JavaScript** — no framework, no
bundler, no runtime dependencies. Every animation runs on a single hand-written render loop, and
all imagery is either inline SVG or royalty-free stock.

> **Disclaimer** — *boxwell* is a fictional brand created as a portfolio piece. All copy, product
> names, prices, and links are placeholder content. Lifestyle and product photography is
> royalty-free stock from [Unsplash](https://unsplash.com).

---

## Gallery

| Gift boxes (horizontal scroll) | Stats (stacking cards) |
| :---: | :---: |
| ![Boxes](docs/screenshots/02-boxes.jpg) | ![Stats](docs/screenshots/03-stats.jpg) |
| **Occasions (radial orbit)** | **Automation (path-drawn timeline)** |
| ![Orbit](docs/screenshots/04-orbit.jpg) | ![Automation](docs/screenshots/05-automation.jpg) |
| **Founder (scroll-masked reveal)** | **Gift Boxes page** |
| ![Founder](docs/screenshots/06-founder.jpg) | ![Gift boxes page](docs/screenshots/07-gift-boxes.jpg) |

---

## Highlights

- 🎁 **Particle gift-box hero** — a pseudo-3D box built from thousands of canvas dots, driven frame-by-frame by scroll position through a multi-stage "unwrap" state machine.
- 🎊 **Custom confetti + ambient particle systems** — screen-space confetti, floating dust, and "pixies" rising from the opened box.
- 📜 **Scroll choreography** — pinned sections map scroll distance to animation progress: a horizontal box conveyor, stacking stat cards, a rotating occasions orbit, and an SVG path that draws itself.
- 🌍 **Bilingual (EN / DE)** — instant language toggle with **no page reload**, persisted to `localStorage`, updating `<html lang>` and `<title>`.
- 📱 **Fully responsive** — a CSS-only hamburger nav (logo-left / menu-right on mobile to clear the notch) across every page.
- ⚡ **Adaptive performance** — one shared `requestAnimationFrame` loop with a self-healing watchdog, a frame-time governor that sheds work under load, and DPI-aware canvas sizing.
- ♿ **Accessible motion** — honors `prefers-reduced-motion`; keyboard-focusable controls.
- 🎬 **Opening animation** — a CSS-driven "unwrap the wrapping paper" intro synced to a confetti burst.

---

## Tech stack

| Area | Choice | Notes |
| --- | --- | --- |
| Markup | **HTML5** | Semantic, self-contained pages |
| Styling | **CSS3** (hand-written) | Custom properties, `clamp()` fluid type, container-free responsive layout — no CSS framework |
| Logic | **JavaScript (ES Modules)** | No framework, no bundler; `import()` for code-splitting the motion engine |
| Rendering | **HTML5 Canvas 2D** | Particle box, confetti, dust — all drawn imperatively |
| Type | **Bricolage Grotesque** + **Instrument Sans** | Google Fonts |
| Imagery | **Inline SVG** + **Unsplash** | Logo & icons are SVG; photography is royalty-free stock |
| Hosting | **Netlify** | Static deploy, zero build step |
| Tooling | **Git / GitHub**, **puppeteer-core** | Version control; headless-Chrome screenshot capture for docs |

---

## Under the hood

### `fx.js` — the motion engine (~600 LOC, zero dependencies)

A single ES module exporting the whole animation toolkit:

- **`GiftBoxScene`** — the hero. On construction it *builds* ~2,500 particles positioned to describe a
  box's faces, edges, two ribbon wraps, a bow (two loops + knot + tails), and lid flaps. Each frame it
  applies a scroll-driven progress value `p ∈ [0,1]` through an eased state machine — **untie → open
  flaps → tip forward → disperse** — then projects every particle through a lightweight perspective
  (`yaw`/`pitch` rotation + focal division), depth-sorts them, and paints them as additive dots. A
  capped scale factor keeps the perspective math stable on any viewport.
- **`ConfettiLayer`** — a fixed, screen-space canvas above the page. Emits rectangles, circles, and
  ribbons with gravity, drag, flutter, and life-based fade; a party-popper helper fires angled jets.
- **`initDust`** — ambient floating specks behind the hero.
- **`bindScrollProgress(el, cb, mode)`** — the choreography primitive. Converts an element's position
  into a normalized progress value (pinned or in-view modes) and only invokes the callback on change.
- **`initFX`** — a declarative effects layer driven by `data-fx` attributes: `reveal`, `tilt`,
  `marquee`, `counter`, `magnet`, `parallax`, and click-`pop` confetti.
- **`bindNav`** — flips the floating nav between dark/light surfaces as the hero scrolls away.

### Render loop, performance, and resilience

- **One shared `requestAnimationFrame`** drives every task, so the page never runs competing loops.
- **Self-healing** — the loop tracks its last frame time; if a backgrounded/frozen tab ever drops the
  chain, a `visibilitychange` handler and an interval watchdog re-kick it (cancelling any stale frame).
- **Adaptive quality governor** — a smoothed frame-time estimate lowers a global `perf` level under
  load, shedding the most expensive work first (radial-gradient glows, then particle counts, then a
  stable fraction of box particles) and ramping back up when frames are cheap. Large viewports start
  conservative and scale up only if the GPU keeps pace.
- **DPI-aware canvas fit** — a `ResizeObserver` + `devicePixelRatio` watcher keeps every canvas's
  backing store matched to its true size, and a per-canvas **pixel budget** caps the backing store on
  huge/Retina displays so fill-rate stays bounded.

### `index.html` — the home page

A standalone document whose inline `type="module"` script wires `fx.js` to the DOM:

- Orchestrates the **opening intro** (scroll lock + confetti synced to the CSS reveal).
- Implements the **EN/DE i18n** — each translatable node carries a `data-de` attribute; the script
  captures the English, swaps `innerHTML`, and persists the choice.
- Runs the **hamburger nav** and the per-section scroll bindings (hero, conveyor, stats, orbit,
  automation path, founder mask).

### The other pages

`Boxes`, `Automation`, and `Contact` are authored as `.dc.html` documents rendered by a small runtime
(`support.js`) and share the same `fx.js` motion engine and responsive nav.

---

## Project structure

```
boxwell/
├── index.html            # Home — standalone, no framework
├── Boxes.dc.html         # Gift boxes
├── Automation.dc.html    # Automation
├── Contact.dc.html       # Contact
├── fx.js                 # Motion engine: particle box, confetti, scroll FX, perf governor
├── support.js            # Lightweight runtime for the .dc.html pages
├── uploads/
│   └── boxwell_logo.svg  # Monochrome, invert-safe wordmark
├── docs/screenshots/     # README imagery
├── netlify.toml          # Static config (publish root, no build)
└── README.md
```

---

## Run locally

The site loads its motion engine with `import('./fx.js')`, which needs a real HTTP origin (not
`file://`):

```bash
git clone https://github.com/smafnan/boxwell-demo.git
cd boxwell-demo
python3 -m http.server 8000
# open http://localhost:8000/index.html
```

Any static server works (`npx serve`, `php -S`, etc.).

## Deployment

Static site, **no build step** — Netlify serves the repository root (see `netlify.toml`):

```bash
netlify deploy --prod --dir .
```

---

## Credits & license

- **Photography** — [Unsplash](https://unsplash.com) (royalty-free).
- **Type** — Bricolage Grotesque & Instrument Sans via Google Fonts.
- Code released under the **MIT License**. *boxwell* branding is fictional and for demonstration only.
