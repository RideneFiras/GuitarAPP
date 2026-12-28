// A sheet over the guitar that scrolls with the phone's own scrolling, so it has native speed, momentum and stopping.
// The scroller covers the screen. Its first child is a gap that hands touches to the strings; the card below it scrolls.
// (Letting touches fall through the scroller itself is not safe: iPhones may then refuse to scroll it.)
export class Sheet {
  constructor(el) { this.el = el; this.gap = el.firstElementChild; this.card = el.lastElementChild; this.need = 0; this.at = 'half'; this.resize(); }
  resize() { const H = innerHeight; this.half = Math.max(60, Math.min(Math.round(H * 0.47), H - this.need)); this.el.style.setProperty('--half', `${this.half}px`); }
  /** Raises the card until its first `px` are visible. */
  fit(px) { this.need = px; this.resize(); }
  /** 'half' and 'full' show it, 'gone' slides it away. */
  to(at) { this.at = at; this.el.toggleAttribute('data-gone', at === 'gone'); if (at !== 'gone') this.el.scrollTo({ top: at === 'full' ? this.half - 60 : 0, behavior: at === 'full' ? 'smooth' : 'instant' }); }
  get scroll() { return this.el.scrollTop; } set scroll(y) { this.el.scrollTo({ top: y, behavior: 'instant' }); }
}
