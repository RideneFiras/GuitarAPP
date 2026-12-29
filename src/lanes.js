// Notes falling down the strings to a line, where they wait to be played.
const BIG = "'Archivo Variable',-apple-system,sans-serif", clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** How much room each step takes on the way down, from how long it lasts. */
export function layout(steps) { let y = 0; return steps.map((s) => { const h = s.end != null ? clamp((s.end - s.t) * 58, 62, 230) : clamp(s.beats * 58, s.chord ? 74 : 48, 170), at = y; y += h; return { y: at, h }; }); }
export class Lanes {
  constructor(canvas, neck) { this.c = canvas; this.g = canvas.getContext('2d'); this.neck = neck; this.steps = []; this.at = 0; this.scroll = 0; this.line = 0; }
  /** `line`: how far down the screen the notes wait. */
  resize(line) { this.line = line; const d = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = Math.ceil(line) + 60; if (this.c.width !== w * d || this.c.height !== h * d) { this.c.width = w * d; this.c.height = h * d; this.c.style.height = `${h}px`; } this.d = d; this.dirty = true; }
  set(steps, at) { this.steps = steps; this.rows = layout(steps); this.at = at; this.scroll = (this.rows[at]?.y ?? 0) - 260; this.flash = []; this.bad = -1e9; this.dirty = true; }
  hit(i) { this.flash.push({ i, t: performance.now() }); this.dirty = true; }
  miss() { this.bad = performance.now(); this.dirty = true; }
  /** `part`: how far into the current step the recording is (0 to 1), or null while waiting. */
  step(dt, part = null) {
    this.on = part != null;    const r = this.rows?.[this.at]; if (!r) return; const goal = r.y + (part ?? 0) * r.h, d = goal - this.scroll; if (Math.abs(d) > 0.3) { this.scroll += Math.abs(d) < 1 ? d : Math.sign(d) * Math.min(Math.abs(d), Math.max(150, Math.abs(d) * 9) * dt); this.dirty = true; }
    this.flash = this.flash.filter((f) => performance.now() - f.t < 420); if (this.flash.length || performance.now() - this.bad < 400) this.dirty = true;
  }
  draw() {
    if (!this.dirty) return; this.dirty = false; const { g, d, neck, line, steps, rows } = this, w = innerWidth, now = performance.now(), x = (n) => neck.toScreen(3.5 - n, 0).x, gap = x(1) - x(2), box = (l, t, ww, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(l, t, ww, h, r) : g.rect(l, t, ww, h); g.fill(); };
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, line + 60); const shade = g.createLinearGradient(0, 0, 0, line); shade.addColorStop(0, 'rgba(0,0,0,.62)'); shade.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = shade; g.fillRect(0, 0, w, line);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.beginPath(); g.rect(0, 0, w, line); g.clip(); const shake = now - this.bad < 400 ? Math.sin((now - this.bad) / 22) * 7 * (1 - (now - this.bad) / 400) : 0;
    for (let i = Math.max(0, this.at - 2); i < steps.length; i++) {
      const s = steps[i], r = rows[i], bottom = line - (r.y - this.scroll) - 4, top = bottom - r.h + 7; if (bottom < 0) break; if (top > line) continue; const done = i < this.at || (i === this.at && this.on) || this.flash.some((f) => f.i === i), cur = i === this.at && !done, bad = cur && now - this.bad < 400;
      g.globalAlpha = done ? 0.95 : cur ? 1 : 0.86; g.fillStyle = done ? '#74d38d' : bad ? '#ff8a75' : cur ? '#fff' : '#cfcdc6'; const dx = cur ? shake : 0, seen = Math.min(bottom, line), mid = Math.max(top + 24, Math.min(seen - 24, (top + seen) / 2));
      if (s.grip) { const on = s.grip.frets.map((f, k) => [6 - k, f]).filter((q) => q[1] !== null), l = x(on[0][0]) - gap * 0.45, e = x(on.at(-1)[0]) + gap * 0.45; box(l + dx, top, e - l, bottom - top, 9); g.fillStyle = '#121212'; g.font = `800 ${Math.min(26, gap * 0.62)}px ${BIG}`; for (const [n, f] of on) g.fillText(f, x(n) + dx, mid); }
      else if (s.chord) { const l = x(s.low ?? 6) - gap * 0.42, e = x(1) + gap * 0.42; box(l + dx, top, e - l, bottom - top, 12); g.fillStyle = '#121212'; g.font = `800 ${Math.min(34, gap * 0.8)}px ${BIG}`; g.fillText(s.chord, (l + e) / 2 + dx, mid); }
      else { box(x(s.string) - gap * 0.45 + dx, top, gap * 0.9, bottom - top, 9); g.fillStyle = '#121212'; g.font = `800 ${Math.min(26, gap * 0.62)}px ${BIG}`; g.fillText(s.fret, x(s.string) + dx, mid);
        if (s.hold && (s.first || !i)) { g.fillStyle = '#fff'; g.textAlign = 'right'; g.font = `800 ${Math.min(24, gap * 0.56)}px ${BIG}`; g.fillText(s.hold, x(6) - gap * 0.75, mid); g.textAlign = 'center'; } }
    }
    g.restore(); g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillRect(x(6) - gap * 0.6, line - 2, gap * 6.2, 4);
    for (const f of this.flash) { const s = steps[f.i], q = (now - f.t) / 420, on = s.grip ? s.grip.frets.flatMap((v, k) => (v === null ? [] : [6 - k])) : s.chord ? [1, 2, 3, 4, 5, 6].filter((n) => n <= (s.low ?? 6)) : [s.string]; g.strokeStyle = `rgba(116,211,141,${1 - q})`; g.lineWidth = 4 * (1 - q) + 0.5; for (const n of on) { g.beginPath(); g.arc(x(n), line, 8 + q * 34, 0, 7); g.stroke(); } }
  }
}
