// A bottom sheet with detents that follows the finger and settles on a spring, like Maps on iOS.
export class Sheet {
  constructor(el) {
    this.el = el; this.y = 0; this.v = 0; this.at = 'half'; this.moved = false; this.drag = null; this.need = 0; this.resize(); this.y = this.stops[this.at];
    el.addEventListener('pointerdown', (e) => this.down(e)); addEventListener('pointermove', (e) => this.move(e)); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => this.up(e));
  }
  resize() { const H = innerHeight, top = H - this.el.offsetHeight; this.stops = { full: top, half: Math.max(top, Math.min(Math.round(H * 0.47), H - this.need)), gone: H + 40 }; }
  /** Makes sure at least `px` of the sheet shows at the half detent. */
  fit(px) { this.need = px; this.resize(); }
  to(at) { this.at = at; if (at !== 'full') this.el.querySelectorAll('.page').forEach((p) => (p.scrollTop = 0)); this.el.toggleAttribute('data-full', at === 'full'); }
  jump() { this.y = this.stops[this.at]; this.v = 0; this.paint(); }
  down(e) {
    this.moved = false; const page = e.target.closest('.page');
    if (this.at === 'full' && page) return; // the list scrolls; the handle moves the sheet
    this.drag = { id: e.pointerId, y0: e.clientY, from: this.y, last: e.clientY, t: e.timeStamp, v: 0 };
  }
  move(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return; const dy = e.clientY - d.y0; if (!this.moved && Math.abs(dy) < 6) return; this.moved = true;
    const dt = Math.max(1, e.timeStamp - d.t); d.v = d.v * 0.6 + (((e.clientY - d.last) / dt) * 1000) * 0.4; d.last = e.clientY; d.t = e.timeStamp;
    const want = d.from + dy, { full, half } = this.stops; this.y = want < full ? full - (full - want) * 0.25 : want > half ? half + (want - half) * 0.45 : want; this.v = 0; this.paint();
  }
  up(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return; this.drag = null; if (!this.moved) return;
    this.v = d.v; const goal = this.y + d.v * 0.18, { full, half } = this.stops; this.to(goal < (full + half) / 2 ? 'full' : 'half'); setTimeout(() => (this.moved = false), 0);
  }
  step(dt) {
    if (this.drag && this.moved) return; const goal = this.stops[this.at]; if (Math.abs(goal - this.y) < 0.3 && Math.abs(this.v) < 4) { if (this.y !== goal) { this.y = goal; this.v = 0; this.paint(); } return; }
    const n = Math.ceil(dt / 0.008), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((goal - this.y) * 300 - this.v * 31) * h; this.y += this.v * h; } this.paint();
  }
  paint() { this.el.style.transform = `translateY(${this.y}px)`; }
}
