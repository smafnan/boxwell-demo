// fx.js — boxwell motion engine: particle gift box, confetti, scroll behaviors
export const PAL = {
  ink: '#17131c', ink2: '#221b28', paper: '#f7f1e6', cream: '#f2e8d8',
  coral: '#e2543e', coralDark: '#c23e2a', gold: '#e8b64c', goldSoft: '#f2c96b',
  mint: '#3fb8a0', blush: '#e88fb0', lilac: '#a78bdb'
};
export const CONF_COLORS = [PAL.coral, PAL.gold, PAL.goldSoft, PAL.mint, PAL.blush, PAL.lilac, '#f3e9d6'];
export const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ramp = (p, a, b) => clamp01((p - a) / (b - a));
export const smooth = t => t * t * (3 - 2 * t);
const TAU = Math.PI * 2;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];

// ---------- resolution / DPI robustness ----------
// A resolution factor (≈1 on a 1280×800 viewport) used to scale particle
// count, velocity, gravity and size so bursts look the same on phones and 4K.
const REF_DIAG = Math.hypot(1280, 800);
export function screenK() {
  if (typeof innerWidth === 'undefined') return 1;
  return Math.min(2.4, Math.max(0.72, Math.hypot(innerWidth, innerHeight) / REF_DIAG));
}
// Keep a canvas's backing store matched to its real CSS size AND the current
// devicePixelRatio — via ResizeObserver + resize + a DPR-change watcher. This
// fixes both the "wrong size until refresh" race and moving a window between
// monitors of different pixel density. onFit(cssW, cssH, dpr) runs on any change.
function autoFit(cv, onFit, opts = {}) {
  const budget = opts.maxPixels || 0, minD = opts.minDpr || 0.6;
  let w = -1, h = -1, d = -1;
  const fit = () => {
    const r = cv.getBoundingClientRect();
    const W = Math.max(2, Math.round(r.width)), H = Math.max(2, Math.round(r.height));
    let D = Math.min(devicePixelRatio || 1, 2);
    // Cap the backing store to a fixed pixel budget so a huge/Retina display
    // does the same per-frame fill work as a laptop (else the shared loop
    // grinds to a halt and the whole scene appears to freeze).
    if (budget) D = Math.max(minD, Math.min(D, Math.sqrt(budget / (W * H))));
    if (W === w && H === h && Math.abs(D - d) < 0.02) return;
    w = W; h = H; d = D;
    cv.width = Math.round(W * D); cv.height = Math.round(H * D);
    if (onFit) onFit(W, H, D);
  };
  fit();
  if (typeof ResizeObserver !== 'undefined') { try { new ResizeObserver(fit).observe(cv); } catch (e) {} }
  addEventListener('resize', fit);
  watchDPR(fit);
  return fit;
}
function watchDPR(cb) {
  if (typeof matchMedia === 'undefined') return;
  const attach = () => {
    let mq;
    try { mq = matchMedia(`(resolution: ${devicePixelRatio}dppx)`); } catch (e) { return; }
    mq.addEventListener('change', () => { cb(); attach(); }, { once: true });
  };
  attach();
}

// ---------- shared rAF (self-healing) ----------
// A single rAF drives every animation. If that chain is ever dropped — which
// browsers can do to a backgrounded/frozen tab — the whole page would freeze
// until refresh. So we track the last frame time and re-kick the loop on tab
// re-focus and via a watchdog, cancelling any stale frame to avoid doubling.
const tasks = new Set();
let rafOn = false, rafPending = false, rafId = 0, lastT = 0, lastFrame = 0;
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
// Adaptive quality governor: tracks a smoothed frame time and lowers `perf`
// (1 → 0.4) when frames get heavy, recovering when they're cheap again. The
// scenes read perfLevel() to shed the most expensive work (radial gradients,
// extra particles) so they stay smooth on weak GPUs / big displays without any
// hand-tuned per-device numbers.
let emaDt = 16.7, perf = 1, warm = 0;
// Start conservative on large viewports (where the freeze happens) so we never
// pay the full cost even once; the governor then ramps quality UP if the GPU
// keeps frames cheap, or DOWN further if it doesn't. Small screens start at 1.
if (typeof innerWidth !== 'undefined') perf = Math.max(0.5, Math.min(1, 1.62 - 0.52 * screenK()));
export function perfLevel() { return perf; }
export let lastError = '';           // surfaced in the ?debug HUD for diagnosis
function loop(t) {
  rafPending = false;
  const raw = t - lastT || 16;
  const dt = Math.min(50, raw); lastT = t; lastFrame = t;
  if (warm++ > 12) {                       // ignore the first few noisy frames
    // Governor uses raw frame time (capped so a single resume-spike can't
    // dominate) and drops harder the worse it gets, so a stuttering big screen
    // recovers within ~1s rather than tens of seconds.
    emaDt = emaDt * 0.9 + Math.min(120, raw) * 0.1;
    if (emaDt > 34) perf = Math.max(0.3, perf - (emaDt > 70 ? 0.12 : 0.03));
    else if (emaDt < 23) perf = Math.min(1, perf + 0.008);   // recover slowly when healthy
  }
  // NOTE: a task that throws is removed so the rest keep running — but that's
  // exactly how a single piece (box / confetti) can silently freeze while fps
  // stays high. Record the error so the HUD can show what/where.
  tasks.forEach(fn => { try { fn(t, dt); } catch (e) { tasks.delete(fn); lastError = ((e && e.message) || String(e)).slice(0, 80); console.error(e); } });
  schedule();
}
function schedule() { if (!rafPending) { rafPending = true; rafId = requestAnimationFrame(loop); } }
function rekick() { if (rafId) { try { cancelAnimationFrame(rafId); } catch (e) {} } rafPending = false; lastT = 0; emaDt = 16.7; warm = 0; schedule(); }
export function onFrame(fn) {
  tasks.add(fn);
  if (!rafOn) { rafOn = true; schedule(); }
  return () => tasks.delete(fn);
}
// Re-focus after the tab was hidden/frozen: force a fresh frame.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) rekick(); });
// Watchdog: if the page is visible but frames have stalled, restart the loop.
if (typeof setInterval !== 'undefined') setInterval(() => {
  if (!rafOn || (typeof document !== 'undefined' && document.hidden)) return;
  if (nowMs() - lastFrame > 500) rekick();
}, 1500);

// scroll velocity (px/frame, smoothed)
let _lastY = typeof scrollY !== 'undefined' ? scrollY : 0;
export let scrollVel = 0;
onFrame(() => { scrollVel = scrollVel * 0.86 + (scrollY - _lastY) * 0.14; _lastY = scrollY; });

// ---------- scroll progress binding ----------
// Pinned sections (taller than viewport w/ sticky child): p = scrolled distance / (h - vh).
// Normal elements: p = journey through viewport (0 = top enters bottom, 1 = bottom leaves top).
export function bindScrollProgress(el, cb, mode = 'auto') {
  let last = -1;
  return onFrame(() => {
    const r = el.getBoundingClientRect(), vh = innerHeight;
    let p;
    const pinned = mode === 'pin' || (mode === 'auto' && r.height > vh * 1.5);
    if (pinned) p = clamp01(-r.top / (r.height - vh));
    else p = clamp01((vh - r.top) / (vh + r.height));
    if (Math.abs(p - last) > 0.0004 || (p === 0 && last !== 0) || (p === 1 && last !== 1)) { last = p; cb(p, r); }
  });
}

export function scrollToEl(el, offset = 90) {
  const y = el.getBoundingClientRect().top + scrollY - offset;
  window.scrollTo({ top: y, behavior: REDUCED ? 'auto' : 'smooth' });
}

// ---------- confetti layer (screen space, above everything) ----------
let _layer = null;
export function confetti() { if (!_layer) _layer = new ConfettiLayer(); return _layer; }
class ConfettiLayer {
  constructor() {
    const cv = document.createElement('canvas');
    cv.setAttribute('data-fx-layer', 'confetti');
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:210';
    document.body.appendChild(cv);
    this.cv = cv; this.ctx = cv.getContext('2d'); this.parts = [];
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.sk = screenK();
    autoFit(cv, (W, H, D) => { this.dpr = D; this.sk = screenK(); }, { maxPixels: 2100000 });
    onFrame((t, dt) => this.frame(dt));
  }
  burst(x, y, o = {}) {
    if (REDUCED) return;
    const { count = 130, angle = -90, spread = 60, power = 15, colors = CONF_COLORS } = o;
    // Fixed sizes/speeds (resolution-independent looks right on every screen);
    // only the count flexes with the perf governor.
    const n = Math.round(count * perf), cap = 1400;
    for (let i = 0; i < n; i++) {
      const a = (angle + rnd(-spread, spread)) * Math.PI / 180;
      const pw = power * rnd(0.35, 1.15);
      const shape = Math.random() < 0.16 ? 'ribbon' : (Math.random() < 0.3 ? 'circ' : 'rect');
      this.parts.push({
        x, y, vx: Math.cos(a) * pw, vy: Math.sin(a) * pw,
        g: rnd(0.22, 0.4), drag: rnd(0.975, 0.99),
        w: shape === 'ribbon' ? rnd(4, 6) : rnd(6, 11), h: shape === 'ribbon' ? rnd(18, 30) : rnd(7, 14),
        rot: rnd(TAU), vr: rnd(-0.25, 0.25), ph: rnd(TAU), fs: rnd(0.12, 0.3),
        col: pick(colors), shape, life: 0, maxLife: rnd(150, 260), wob: rnd(0.6, 2)
      });
    }
    if (this.parts.length > cap) this.parts.splice(0, this.parts.length - cap);
  }
  popper(x, y, scale = 1) { // party-popper: two angled jets + fountain
    this.burst(x, y, { angle: -68, spread: 26, power: 19 * scale, count: 90 * scale | 0 });
    this.burst(x, y, { angle: -112, spread: 26, power: 19 * scale, count: 90 * scale | 0 });
    this.burst(x, y, { angle: -90, spread: 75, power: 11 * scale, count: 70 * scale | 0 });
  }
  frame(dt) {
    const { ctx, cv } = this; const k = dt / 16.7;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!this.parts.length) return;
    ctx.save(); ctx.scale(this.dpr, this.dpr);
    this.parts = this.parts.filter(p => {
      p.life += k;
      p.vy += p.g * k; p.vx *= Math.pow(p.drag, k); p.vy *= Math.pow(p.drag, k);
      p.x += p.vx * k + Math.sin(p.ph) * p.wob * k; p.y += p.vy * k;
      p.rot += p.vr * k; p.ph += p.fs * k;
      const fade = 1 - clamp01((p.life - p.maxLife * 0.75) / (p.maxLife * 0.25));
      if (fade <= 0 || p.y > innerHeight + 60) return false;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.col;
      const sy = Math.abs(Math.sin(p.ph)) * 0.85 + 0.15; // flutter
      if (p.shape === 'circ') { ctx.beginPath(); ctx.arc(0, 0, p.w * 0.5, 0, TAU); ctx.fill(); }
      else { ctx.scale(1, sy); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      ctx.restore();
      return true;
    });
    ctx.restore();
  }
}

// ---------- ambient floating dust ----------
export function initDust(cv, { count = 60, color = '246,235,214', alpha = 0.5, size = 2.4 } = {}) {
  const ctx = cv.getContext('2d');
  let dpr = Math.min(devicePixelRatio || 1, 2);
  let W = 0, H = 0, pts = [];
  autoFit(cv, (w, h, d) => {
    W = w; H = h; dpr = d;
    if (!pts.length) pts = Array.from({ length: count }, () => ({
      x: rnd(W), y: rnd(H), r: rnd(0.8, size), ph: rnd(TAU), sp: rnd(0.08, 0.35), a: rnd(0.25, 1)
    }));
  }, { maxPixels: 1300000 });
  return onFrame((t, dt) => {
    const k = dt / 16.7;
    ctx.clearRect(0, 0, cv.width, cv.height); ctx.save(); ctx.scale(dpr, dpr);
    for (const p of pts) {
      p.ph += 0.008 * k;
      p.x += Math.sin(p.ph * 0.9) * 0.18 * k; p.y -= p.sp * k;
      if (p.y < -6) { p.y = H + 6; p.x = rnd(W); }
      ctx.globalAlpha = alpha * p.a * (0.6 + 0.4 * Math.sin(p.ph * 2));
      ctx.fillStyle = `rgb(${color})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  });
}

// ---------- THE particle gift box ----------
export class GiftBoxScene {
  constructor(cv, opts = {}) {
    this.cv = cv; this.ctx = cv.getContext('2d');
    this.motion = opts.motion ?? 1;
    this.calm = opts.calm || REDUCED;
    this.onBurst = opts.onBurst;
    this.pT = 0; this.p = 0; this.mx = 0; this.my = 0; this.tmx = 0; this.tmy = 0;
    this.pixies = []; this.burstFired = false;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.sk = screenK();
    this.W = 2; this.H = 2;
    this.build();
    autoFit(cv, (W, H, D) => { this.W = W; this.H = H; this.dpr = D; this.sk = screenK(); }, { maxPixels: 2100000 });
    (opts.pointerEl || cv.parentElement || cv).addEventListener('pointermove', e => {
      this.tmx = (e.clientX / innerWidth) * 2 - 1; this.tmy = (e.clientY / innerHeight) * 2 - 1;
    });
    this.stop = onFrame((t, dt) => this.frame(t, dt));
  }
  setProgress(p) { this.pT = clamp01(p); if (this.calm) this.p = this.pT; }
  build() {
    const m = this.motion, P = this.parts = [];
    const creams = ['#f2e8d8', '#f2e8d8', '#f2e8d8', '#f7efdd', '#e8b64c', '#e2b98a'];
    const corals = ['#e2543e', '#e2543e', '#e86a50', '#e88fb0', '#e8b64c'];
    const add = (x, y, z, grp, col, u = 0, extra) => P.push(Object.assign({
      x, y, z, grp, col, u, seed: Math.random(),
      jp: rnd(TAU), js: rnd(0.0006, 0.0016), ja: rnd(1.6, 4.2), sz: rnd(1.6, 3.1)
    }, extra));
    const HX = 150, HZ = 130, BT = 100, BB = -150;
    // body sides
    for (let i = 0; i < 500 * m; i++) {
      const f = (Math.random() * 4) | 0, y = rnd(BB, BT);
      if (f === 0) add(rnd(-HX, HX), y, HZ, 'body', pick(creams));
      else if (f === 1) add(rnd(-HX, HX), y, -HZ, 'body', pick(creams));
      else if (f === 2) add(HX, y, rnd(-HZ, HZ), 'body', pick(creams));
      else add(-HX, y, rnd(-HZ, HZ), 'body', pick(creams));
    }
    // body edges (definition): verticals + top rim
    for (let i = 0; i < 170 * m; i++) {
      const e = (Math.random() * 4) | 0, y = rnd(BB, BT);
      const sx = e < 2 ? 1 : -1, sz = e % 2 ? 1 : -1;
      add(sx * HX, y, sz * HZ, 'body', '#f7efdd', 0, { sz: rnd(2, 3.4) });
    }
    for (let i = 0; i < 90 * m; i++) {
      const e = (Math.random() * 4) | 0, t = rnd(-1, 1);
      if (e === 0) add(t * HX, BT, HZ, 'body', '#f7efdd', 0, { sz: rnd(2, 3.2) });
      else if (e === 1) add(t * HX, BT, -HZ, 'body', '#f7efdd', 0, { sz: rnd(2, 3.2) });
      else if (e === 2) add(HX, BT, t * HZ, 'body', '#f7efdd', 0, { sz: rnd(2, 3.2) });
      else add(-HX, BT, t * HZ, 'body', '#f7efdd', 0, { sz: rnd(2, 3.2) });
    }
    // two cardboard flaps closing the top: left half + right half, meeting at a center seam
    for (let i = 0; i < 185 * m; i++) add(rnd(-HX, -2), BT, rnd(-HZ, HZ), 'flapL', pick(creams));
    for (let i = 0; i < 185 * m; i++) add(rnd(2, HX), BT, rnd(-HZ, HZ), 'flapR', pick(creams));
    for (let i = 0; i < 55 * m; i++) { // seam + flap edge emphasis
      const t = rnd(-HZ, HZ);
      add(rnd(-7, -1), BT, t, 'flapL', '#f7efdd', 0, { sz: rnd(2, 3.2) });
      add(rnd(1, 7), BT, t, 'flapR', '#f7efdd', 0, { sz: rnd(2, 3.2) });
    }
    // two ribbon wraps; u = rope distance from the bow. w=0 comes off first (to the left), w=1 second (to the right)
    const BW = 17;
    for (let i = 0; i < 250 * m; i++) {
      const f = (Math.random() * 4) | 0, y = rnd(BB, BT), u = (BT - y) / (BT - BB);
      const c = pick(corals);
      if (f === 0) add(rnd(-BW, BW), y, HZ + 3, 'band', c, u, { w: 1 });
      else if (f === 1) add(rnd(-BW, BW), y, -HZ - 3, 'band', c, u, { w: 1 });
      else if (f === 2) add(HX + 3, y, rnd(-BW, BW), 'band', c, u, { w: 0 });
      else add(-HX - 3, y, rnd(-BW, BW), 'band', c, u, { w: 0 });
    }
    // ribbon cross over the top; u = normalized rope-distance from the bow
    for (let i = 0; i < 150 * m; i++) {
      const c = pick(corals);
      if (Math.random() < 0.5) { const z = rnd(-HZ, HZ); add(rnd(-BW, BW), BT + 4, z, 'bandTop', c, Math.abs(z) / HZ * 0.5, { w: 1 }); }
      else { const x = rnd(-HX, HX); add(x, BT + 4, rnd(-BW, BW), 'bandTop', c, Math.abs(x) / HX * 0.5, { w: 0 }); }
    }
    // bow: two loops + knot + tails
    const knot = { x: 0, y: 118, z: 0 };
    for (const s of [-1, 1]) {
      const n = 120 * m;
      for (let i = 0; i < n; i++) {
        const u = (i / n) * TAU;
        const px = (1 - Math.cos(u)) * 48 * s;
        const py = Math.sin(u) * 34 + (1 - Math.cos(u)) * 6;
        const pz = Math.sin(u * 2) * 8;
        const cs = Math.cos(0.22 * s), sn = Math.sin(0.22 * s);
        add(knot.x + px * cs - pz * sn + rnd(-4, 4), knot.y + py + rnd(-4, 4), knot.z + px * sn + pz * cs + rnd(-4, 4),
          'loop', pick(corals), u / TAU, { side: s, w: s < 0 ? 0 : 1 });
      }
    }
    for (let i = 0; i < 44 * m; i++) { // knot
      const a = rnd(TAU), b = rnd(TAU), r = 15;
      add(knot.x + Math.cos(a) * Math.sin(b) * r, knot.y + Math.cos(b) * r, knot.z + Math.sin(a) * Math.sin(b) * r, 'knot', '#e8b64c', rnd(), { w: 1 });
    }
    for (const s of [-1, 1]) { // tails on front of lid
      for (let i = 0; i < 34 * m; i++) {
        const u = rnd();
        add(s * (8 + u * 22) + rnd(-4, 4), 112 - u * 54, HZ + 4, 'tail', pick(corals), u, { side: s, w: s < 0 ? 0 : 1 });
      }
    }
  }
  frame(t, dt) {
    const { ctx, cv } = this; if (!cv.isConnected) return;
    const k = dt / 16.7;
    this.p += (this.pT - this.p) * Math.min(1, 0.09 * k);
    this.mx += (this.tmx - this.mx) * 0.04 * k; this.my += (this.tmy - this.my) * 0.04 * k;
    const p = this.p;
    const untie = ramp(p, 0.05, 0.32);
    const stA = smooth(ramp(untie, 0, 0.58));   // first ribbon wrap — slides off to the left
    const stB = smooth(ramp(untie, 0.42, 1));   // second wrap — follows to the right
    const open = smooth(ramp(p, 0.36, 0.56));
    const tip = smooth(ramp(p, 0.56, 0.8));     // box tips toward the viewer, inside facing the screen
    const disperse = ramp(p, 0.78, 0.94);
    const eo = v => { const e = 1 - Math.pow(1 - v, 3); return e * (1 + 0.06 * Math.sin(e * Math.PI)); };
    const thL = 2.35 * eo(smooth(ramp(p, 0.34, 0.52)));
    const thR = 2.35 * eo(smooth(ramp(p, 0.36, 0.55)));
    const W = this.W, H = this.H, cx = W / 2, cy = H / 2 + H * 0.06;
    // S is capped: on tall displays (min side > ~1260px) the un-capped tip scale
    // pushed the perspective denominator below zero, yielding a negative glow
    // radius that made createRadialGradient throw — which froze the box after one
    // play. 3.4 is above what laptops reach, so their look is unchanged.
    const S = Math.min(3.4, Math.min(W, H) / 780 * (1 + open * 0.08) * (1 + tip * 1.75));
    const FOV = 760;
    const yaw = (Math.sin(t * 0.00022) * 0.32 + this.mx * 0.28 + untie * 0.12) * (1 - tip) + Math.sin(t * 0.0016) * 0.05 * tip * (1 - tip);
    const pitch = (-0.34 + this.my * 0.1 - open * 0.04) * (1 - tip) - 1.54 * tip;
    const bob = Math.sin(t * 0.0006) * 7 * (1 - tip);
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw), cpit = Math.cos(pitch), spit = Math.sin(pitch);

    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.save(); ctx.scale(this.dpr, this.dpr);

    // floor shadow (a full radial-gradient fill every frame — the first thing
    // we drop when the governor says the GPU is struggling)
    const shA = 0.34 * (1 - disperse) * (1 - tip);
    if (shA > 0.01 && perf > 0.7) {
      const sy = cy + 190 * S * 1.6;
      const g = ctx.createRadialGradient(cx, sy, 10, cx, sy, 260 * S * 1.7);
      g.addColorStop(0, `rgba(0,0,0,${shA})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.save(); ctx.translate(cx, sy); ctx.scale(1, 0.28); ctx.translate(-cx, -sy);
      ctx.beginPath(); ctx.arc(cx, sy, 260 * S * 1.7, 0, TAU); ctx.fill(); ctx.restore();
    }

    const buf = this._buf || (this._buf = []);
    buf.length = 0;
    // When the governor says the GPU is struggling, draw only a stable ~perf
    // fraction of the box's particles (q.seed is fixed per particle, so the
    // cloud just gets sparser — it doesn't flicker). This is the dominant cost
    // on big displays and the thing that actually unfreezes them.
    const drawSkip = perf < 0.92;
    for (const q of this.parts) {
      if (drawSkip && q.seed > perf) continue;
      let x = q.x, y = q.y, z = q.z, a = 1;
      // jitter — always alive
      const j = Math.sin(t * q.js + q.jp) * q.ja;
      x += j; y += Math.cos(t * q.js * 0.8 + q.jp) * q.ja * 0.7; z += j * 0.6;

      if (q.grp === 'band') {
        // each wrap peels off its side: lift off the face, swing out, drop past the box
        const st = q.w ? stB : stA, sd = q.w ? 1 : -1;
        const kk = clamp01(st * 1.75 - q.u * 0.5);
        if (kk > 0) {
          const peel = smooth(Math.min(1, kk / 0.45));
          const drop = smooth(clamp01((kk - 0.45) / 0.55));
          x += sd * (peel * 70 + drop * 260) + Math.sin(drop * 6 + q.seed * 6) * 22 * drop;
          y += peel * 34 * (1 - drop) - drop * drop * 500;
          z *= 1 - 0.35 * drop;
          a = 1 - ramp(drop, 0.6, 1);
        }
      } else if (q.grp === 'bandTop') {
        const st = q.w ? stB : stA, sd = q.w ? 1 : -1;
        const kk = clamp01(st * 1.9 - q.u * 0.4);
        if (kk > 0) {
          const peel = smooth(Math.min(1, kk / 0.4));
          const drop = smooth(clamp01((kk - 0.4) / 0.6));
          x += sd * (peel * 90 + drop * 300) + Math.sin(drop * 7 + q.seed * 6) * 20 * drop;
          y += peel * 40 * (1 - drop) - drop * drop * 460;
          a = 1 - ramp(drop, 0.6, 1);
        }
      } else if (q.grp === 'loop') {
        const st = q.w ? stB : stA;
        const e = smooth(clamp01(st * 1.5 - q.u * 0.3));
        x += q.side * e * 220 + Math.sin(e * 7 + q.seed * 5) * 16 * e;
        y += Math.sin(e * Math.PI) * 80 - e * e * 340;
        z += (q.seed - 0.5) * 70 * e;
        a = 1 - ramp(e, 0.68, 1);
      } else if (q.grp === 'knot') {
        const e = smooth(ramp(stB, 0.45, 1));
        x += e * 60 + Math.sin(e * 8) * 12 * e;
        y += Math.sin(e * Math.PI) * 50 - e * e * 400;
        a = 1 - ramp(e, 0.7, 1);
      } else if (q.grp === 'tail') {
        const st = q.w ? stB : stA;
        const e = smooth(clamp01(st * 1.6 - q.u * 0.3));
        x += q.side * e * 190 + Math.sin(e * 8 + q.side * 3) * 18 * e;
        y += Math.sin(e * Math.PI) * 40 - e * e * 380;
        a = 1 - ramp(e, 0.7, 1);
      } else if (q.grp === 'flapL' && thL > 0.001) {
        // cardboard flap: hinges along the LEFT top edge (x=-150), swings up & outward
        const lx = x + 150, ly = y - 100;
        const ca = Math.cos(thL), sa = Math.sin(thL);
        x = -150 + lx * ca - ly * sa; y = 100 + lx * sa + ly * ca;
      } else if (q.grp === 'flapR' && thR > 0.001) {
        // mirrored flap: hinges along the RIGHT top edge (x=+150)
        const lx = 150 - x, ly = y - 100;
        const ca = Math.cos(thR), sa = Math.sin(thR);
        x = 150 - lx * ca + ly * sa; y = 100 + lx * sa + ly * ca;
      }
      if (a <= 0.02) continue;
      // disperse: everything sails up & out
      if (disperse > 0) {
        const d = Math.pow(disperse, 1.4);
        const nx = x / 150, nyd = (y + 40) / 150, nz = z / 130;
        x += nx * d * 420; y += (nyd * 0.4 + 0.9 + q.seed) * d * 380; z += nz * d * 420;
        a *= 1 - disperse;
      }
      // world: yaw (x,z) then pitch (y,z)
      let wx = x * cyaw + z * syaw, wz = -x * syaw + z * cyaw, wy = y;
      let vy = wy * cpit - wz * spit, vz = wy * spit + wz * cpit;
      wy = vy + bob;
      const ps = FOV / (FOV + vz * S * 2 + 200);
      buf.push({ sx: cx + wx * ps * S, sy: cy - wy * ps * S, r: q.sz * ps * S * 1.15, a: a * (0.35 + 0.65 * clamp01((ps - 0.6) * 2.2)), col: q.col, z: vz });
    }
    buf.sort((m, n) => n.z - m.z);
    for (const b of buf) {
      ctx.globalAlpha = b.a; ctx.fillStyle = b.col;
      ctx.beginPath(); ctx.arc(b.sx, b.sy, Math.max(0.4, b.r), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // mouth glow + pixies
    const mouth = (() => { // project the box mouth (0,100,0)
      const myw = 100;
      let wy = myw * cpit, wz = myw * spit;
      const ps = FOV / (FOV + wz * S * 2 + 200);
      return { x: cx, y: cy - (wy + bob) * ps * S, s: ps * S };
    })();
    if (open > 0.12 && p < 0.97) {
      const ga = Math.min(0.85, 0.32 * open + 0.55 * tip) * (1 - ramp(p, 0.84, 0.96));
      const gr = Math.max(1, 240 * mouth.s * (0.6 + open) * (perf > 0.7 ? 1 : 0.72));   // guard >0 so createRadialGradient can't throw
      const g = ctx.createRadialGradient(mouth.x, mouth.y, 4, mouth.x, mouth.y, gr);
      g.addColorStop(0, `rgba(242,201,107,${ga})`); g.addColorStop(1, 'rgba(242,201,107,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mouth.x, mouth.y, gr, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    // Fixed sizes/speeds; count flexes only with the perf governor.
    const cap = Math.min(320, 230 * this.motion);
    if (!this.calm && open > 0.5 && disperse < 0.6 && this.pixies.length < cap) {
      for (let i = 0; i < (2 + tip * 5) * this.motion * perf; i++) this.pixies.push({
        x: mouth.x + rnd(-130, 130) * mouth.s, y: mouth.y + rnd(-8, 8),
        vx: rnd(-0.5, 0.5), vy: rnd(-2.1, -0.7), ph: rnd(TAU), fs: rnd(0.05, 0.14),
        r: rnd(1.4, 3.4), col: pick([PAL.gold, PAL.goldSoft, PAL.mint, PAL.blush, '#fff6e6']), life: 0, max: rnd(160, 300)
      });
    }
    if (this.pixies.length) {
      ctx.globalCompositeOperation = 'lighter';
      this.pixies = this.pixies.filter(px => {
        px.life += k; px.ph += px.fs * k;
        px.x += (px.vx + Math.sin(px.ph) * 0.9 + (px.x - cx) * 0.02 * tip) * k;
        px.y += (px.vy * (1 + (disperse + tip) * 2.5) + (px.y - mouth.y) * 0.025 * tip) * k;
        const tw = 0.5 + 0.5 * Math.sin(px.ph * 3);
        const fade = (1 - px.life / px.max) * (1 - disperse * 0.7);
        if (fade <= 0 || px.y < -20) return false;
        ctx.globalAlpha = 0.13 * tw * fade;
        ctx.fillStyle = px.col; ctx.beginPath(); ctx.arc(px.x, px.y, px.r * 3.2, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.95 * tw * fade;
        ctx.beginPath(); ctx.arc(px.x, px.y, px.r, 0, TAU); ctx.fill();
        return true;
      });
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // burst trigger
    if (!this.burstFired && p > 0.79) {
      this.burstFired = true;
      const r = cv.getBoundingClientRect();
      this.onBurst && this.onBurst(r.left + mouth.x, r.top + mouth.y);
    }
    if (this.burstFired && p < 0.6) this.burstFired = false;
  }
}

// ---------- declarative FX via data attributes ----------
export function initFX(root = document, opts = {}) {
  const motion = opts.motion ?? 1;
  // reveal
  const toReveal = [];
  root.querySelectorAll('[data-fx~="reveal"]').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.top > innerHeight * 0.86 && !REDUCED) toReveal.push(el);
  });
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target, d = +(el.dataset.fxD || 0);
      el.style.transition = `opacity .9s cubic-bezier(.22,1,.36,1) ${d}ms, transform 1.05s cubic-bezier(.22,1,.36,1) ${d}ms`;
      el.style.opacity = el.dataset._op; el.style.transform = el.dataset._tf;
      io.unobserve(el);
    });
  }, { threshold: 0.12 });
  toReveal.forEach(el => {
    el.dataset._op = el.style.opacity || '1';
    el.dataset._tf = el.style.transform || 'none';
    const from = el.dataset.fxFrom || 'up';
    const tf = { up: 'translateY(52px)', down: 'translateY(-40px)', left: 'translateX(-64px)', right: 'translateX(64px)', pop: 'scale(.72)', flip: 'perspective(1000px) rotateX(28deg) translateY(40px)' }[from] || 'translateY(52px)';
    el.style.opacity = '0';
    el.style.transform = (el.dataset._tf !== 'none' ? el.dataset._tf + ' ' : '') + tf;
    io.observe(el);
  });
  // counters
  root.querySelectorAll('[data-fx~="counter"]').forEach(el => {
    const to = parseFloat(el.dataset.to || '0'), suf = el.dataset.suffix || '', pre = el.dataset.prefix || '';
    const dur = +(el.dataset.dur || 1500);
    el.textContent = pre + '0' + suf;
    const o = new IntersectionObserver(es => {
      es.forEach(en => {
        if (!en.isIntersecting) return; o.unobserve(el);
        const t0 = performance.now();
        const stop = onFrame(t => {
          const q = clamp01((t - t0) / dur), e = 1 - Math.pow(1 - q, 3);
          el.textContent = pre + Math.round(to * e) + suf;
          if (q >= 1) stop();
        });
      });
    }, { threshold: 0.5 });
    o.observe(el);
  });
  // parallax
  root.querySelectorAll('[data-fx~="parallax"]').forEach(el => {
    const sp = parseFloat(el.dataset.speed || '0.2');
    const base = el.style.transform && el.style.transform !== 'none' ? el.style.transform + ' ' : '';
    onFrame(() => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -80 || r.top > innerHeight + 80) return;
      const off = (r.top + r.height / 2 - innerHeight / 2) * sp;
      el.style.transform = `${base}translate3d(0,${off.toFixed(1)}px,0)`;
    });
  });
  // tilt
  if (!REDUCED) root.querySelectorAll('[data-fx~="tilt"]').forEach(el => {
    const base = el.style.transform && el.style.transform !== 'none' ? el.style.transform + ' ' : '';
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      el.style.transition = 'transform .12s ease-out';
      el.style.transform = `${base}perspective(900px) rotateX(${(-py * 9).toFixed(2)}deg) rotateY(${(px * 11).toFixed(2)}deg) translateZ(8px)`;
    });
    el.addEventListener('pointerleave', () => {
      el.style.transition = 'transform .7s cubic-bezier(.22,1,.36,1)';
      el.style.transform = base + 'perspective(900px)';
    });
  });
  // marquee (author content twice inside track)
  root.querySelectorAll('[data-fx~="marquee"]').forEach(el => {
    const dir = parseFloat(el.dataset.dir || '1'), base = parseFloat(el.dataset.speed || '50');
    let x = 0;
    onFrame((t, dt) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const half = el.scrollWidth / 2; if (!half) return;
      x -= (base + Math.min(600, Math.abs(scrollVel) * 22)) * (dt / 1000) * dir;
      if (x < -half) x += half; if (x > 0) x -= half;
      el.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
    });
  });
  // magnetic buttons
  if (!REDUCED) root.querySelectorAll('[data-fx~="magnet"]').forEach(el => {
    let tx = 0, ty = 0, cxv = 0, cyv = 0;
    addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy), rad = Math.max(r.width, 110);
      if (dist < rad) { tx = dx * 0.22; ty = dy * 0.22; } else { tx = 0; ty = 0; }
    }, { passive: true });
    onFrame(() => {
      cxv += (tx - cxv) * 0.14; cyv += (ty - cyv) * 0.14;
      if (Math.abs(cxv) > 0.05 || Math.abs(cyv) > 0.05) el.style.translate = `${cxv.toFixed(1)}px ${cyv.toFixed(1)}px`;
    });
  });
  // confetti pop on click (delays navigation if href)
  root.querySelectorAll('[data-fx~="pop"]').forEach(el => {
    el.addEventListener('click', e => {
      const r = el.getBoundingClientRect();
      confetti().popper(r.left + r.width / 2, r.top + r.height / 2, 0.8 * motion);
      const a = el.closest('a[href]');
      if (a && !REDUCED) { e.preventDefault(); setTimeout(() => { location.href = a.href; }, 550); }
    });
  });
  // accordion
  root.querySelectorAll('[data-acc-head]').forEach(head => {
    head.addEventListener('click', () => {
      const item = head.parentElement, body = item.querySelector('[data-acc-body]'), ico = head.querySelector('[data-acc-ico]');
      const open = body.style.gridTemplateRows === '1fr';
      body.style.gridTemplateRows = open ? '0fr' : '1fr';
      if (ico) ico.style.transform = open ? 'rotate(0deg)' : 'rotate(45deg)';
      head.parentElement.style.background = open ? 'rgba(255,253,248,.75)' : '#fffdf8';
    });
  });
}

// nav color flip helper: pass fn returning true when nav should be "dark surface" (light text)
export function bindNav(nav, isDarkFn) {
  const links = nav.querySelectorAll('[data-navlink]');
  const logo = nav.querySelector('[data-navlogo]');
  let cur = null;
  onFrame(() => {
    const dark = isDarkFn();
    if (dark === cur) return; cur = dark;
    nav.style.background = dark ? 'rgba(23,19,28,.55)' : 'rgba(247,241,230,.72)';
    nav.style.borderColor = dark ? 'rgba(247,241,230,.14)' : 'rgba(23,19,28,.12)';
    nav.style.boxShadow = dark ? 'none' : '0 12px 32px rgba(23,19,28,.10)';
    links.forEach(l => { l.style.color = dark ? '#f7f1e6' : '#17131c'; });
    if (logo) logo.style.filter = dark ? 'invert(1)' : 'none';
  });
}
