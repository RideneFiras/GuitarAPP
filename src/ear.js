import { PitchDetector } from 'pitchy';
import { energies, findChord, LOW, together, WINDOW } from './chord.js';
import { pitch } from './listen.js';
// Turns raw pitch readings into steady, forgiving answers. Pure logic, so it can be tested without a microphone.
export const GOOD = 8, LEAVE = 14, NEAR = 25, FAR = 34; // cents: in tune up to GOOD, until past LEAVE; "a bit" up to NEAR, until past FAR
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

/**
 * Which string is this, and how far off? Phone microphones lose the deep part of low strings, so a reading may really
 * be the 2nd or 3rd harmonic. Those are considered too, with a handicap; the string being tuned gets a small advantage,
 * and a bigger one (`lock`) when the player tapped it.
 */
export function match(exact, open, current, lock = 45) {
  let best = null; for (const [k, midi] of Object.entries(open)) for (const [up, handicap] of [[0, 0], [12, 60], [19.02, 110]]) {
    const cents = (exact - midi - up) * 100, cost = Math.abs(cents) + handicap - (+k === current ? (up ? 45 : lock) : 0); if (!best || cost < best.cost) best = { string: +k, cents, cost };
  } return best;
}

export class Tuner {
  constructor(open) { this.open = open; this.reset(1); }
  reset(string, lock = 45) { this.string = string; this.lock = lock; this.seen = []; this.good = this.near = false; this.out = 0; this.other = 0; this.since = 0; this.last = -1e9; }
  /** p: { exact } or null. Returns { string, cents, tone, settled } while there is something to say, else null. */
  feed(p, t) {
    if (!p) { if (t - this.last > 250) { this.seen = []; this.since = 0; } return null; }
    const m = match(p.exact, this.open, this.string, this.lock); if (Math.abs(m.cents) > 350) return null;
    if (m.string !== this.string) { if (++this.other < 4) return null; this.reset(m.string); } this.other = 0; this.last = t;
    const now = median([...this.seen.slice(p.clarity < 0.95 ? -10 : -4), m.cents]); this.seen.push(m.cents); if (this.seen.length > 10) this.seen.shift(); if (this.seen.length < 2) return null;
    const was = this.good, d = Math.abs(now); this.out = was && d > LEAVE ? this.out + 1 : 0; this.good = was ? this.out < 3 : d <= GOOD; this.near = d <= (this.near ? FAR : NEAR); if (this.good && !was) this.since = t; if (!this.good) this.since = 0;
    return { string: this.string, cents: now, tone: this.good ? 'good' : this.near ? 'near' : 'off', settled: this.good && t - this.since > 350 };
  }
}

const ANY = 'any'; // after the app's own sound: nothing counts until the player strikes a string
/** Follows a melody: a note counts once, and playing the same note again needs a new pluck. */
export class Melody {
  held = 0; midi = 0; fresh = true; done = null;
  pluck() { this.fresh = true; }
  feed(p, want) { // 'right', 'wrong' or null
    if (!p) { this.held = 0; return null; }
    this.held = Math.abs(p.exact - this.midi) < 0.6 ? this.held + 1 : 0; if (!this.held) this.midi = Math.round(p.exact);
    const off = p.exact - want, same = [0, 12].some((o) => Math.abs(off - o) < 0.45); // an octave up is the phone missing the low part
    if (same) { if (this.held < 1 || (!this.fresh && (this.done === want || this.done === ANY))) return null; this.done = want; this.fresh = false; this.held = 0; return 'right'; }
    if (this.held === 7 && this.done !== null && [0, 12].some((o) => Math.abs(p.exact - this.done - o) < 0.6) && !this.fresh) return null; // the last note still ringing
    return this.held === 7 ? 'wrong' : null;
  }
}

/** Notices when strings are struck, at any volume: compares with the last moments and with the room. */
export class Strums {
  past = []; at = -1e9; room = 0.0005;
  feed(level, t) {
    this.room = level < this.room ? this.room * 0.8 + level * 0.2 : Math.min(this.room * 1.001, 0.02);
    const floor = this.past.length ? Math.min(...this.past) : Infinity; this.past.push(level); if (this.past.length > 6) this.past.shift();
    if (level > Math.max(0.0009, this.room * 2.2) && level > floor * 1.45 && t - this.at > 170) { this.at = t; return true; } return false;
  }
}

/**
 * Follows fingerpicking, where the other strings keep ringing: compares the sound just before a pluck with the sound
 * after it, and asks which of the chord's strings was added.
 */
export class Picks {
  struck = -1e9; before = null; last = null; hits = 0; live = false;
  strum(t) { this.struck = t; this.before = this.last; this.hits = 0; this.live = true; }
  /** `now` are the energies at each semitone, `among` the notes the held chord can give. */
  feed(now, want, among, t) {
    const since = t - this.struck; if (!this.live || since > 60) { if (!this.live) this.last = now; } if (want == null || !this.live || since < 70) return null;
    const rise = (m) => [[0, 1], [12, 0.8], [19, 0.5]].reduce((s, [up, w]) => { const k = m + up - LOW; return k < 0 || k >= now.length ? s : s + w * Math.max(0, now[k] - 0.9 * (this.before?.[k] ?? 0)); }, 0);
    const low = (m) => rise(m) * (m < LOW ? 1.7 : 1), mine = low(want), best = Math.max(...among.map(low)), top = Math.max(...now);
    if (mine > 0.06 * top && mine >= 0.62 * best) { if (++this.hits < 2) return null; this.live = false; this.last = now; return 'right'; }
    this.hits = 0; if (since > 380) { this.live = false; this.last = now; return best > 0.1 * top ? 'wrong' : null; } return null;
  }
}

/** Follows two or more strings struck together, in a riff: one answer per strum. */
export class Grips {
  struck = -1e9; before = null; last = null; hits = 0; live = false; name = null;
  strum(t) { this.struck = t; this.before = this.last; this.hits = 0; this.live = true; }
  feed(now, job, t, rate) {
    const since = t - this.struck; if (!this.live) this.last = now; if (!job || !this.live || since < 70) return null; const r = together(now, this.before, job.want, job.shapes, rate);
    if (r.ok) { if (++this.hits < 2) return null; this.live = false; this.last = now; return 'right'; } this.hits = 0; if (since > 420) { this.live = false; this.last = now; this.name = r.best; return 'wrong'; } return null;
  }
}

/** Follows chords while they ring. The next chord counts as soon as it is heard; the same chord again needs a new strum. */
export class Chords {
  hits = 0; fresh = true; done = null; struck = -1e9; told = true;
  strum(t) { this.fresh = true; this.struck = t; this.told = false; this.hits = 0; }
  feed(name, want, t) { // 'right', 'wrong' or null
    if (name && name === want) { if (!this.fresh && (this.done === want || this.done === ANY)) return null; if (++this.hits < 2) return null; this.hits = 0; this.done = want; this.fresh = false; this.told = true; return 'right'; }
    this.hits = 0; if (!this.told && t - this.struck > 650) { this.told = true; return name ? 'wrong' : null; } return null;
  }
}

/**
 * The whole ear: give it the latest WINDOW samples about 40 times a second and it says what happened.
 * `job` is { kind: 'tune' } | { kind: 'note', want } | { kind: 'chord', want, shapes, capo }
 * | { kind: 'pick', want, among } | { kind: 'together', want: { id, frets }, shapes } | { kind: 'riff', want, among }: single notes, while earlier ones may still ring | { kind: 'wait' }, which only notices strums.
 */
const SHORT = 4096;
export class Ear {
  constructor(rate, open) { this.rate = rate; this.tuner = new Tuner(open); this.det = PitchDetector.forFloat32Array(SHORT); this.reset(); }
  reset() { this.strums = new Strums(); this.melody = new Melody(); this.chords = new Chords(); this.picks = new Picks(); this.grips = new Grips(); this.tick = 0; }
  /** Forget everything, and let nothing count until a string is struck. */
  deafen() { this.reset(); for (const f of [this.melody, this.chords]) { f.fresh = false; f.done = ANY; } }
  hear(buf, t, job, tell) {
    let e = 0; for (let i = buf.length - 2048; i < buf.length; i++) e += buf[i] * buf[i]; const level = Math.sqrt(e / 2048), out = { level, struck: this.strums.feed(level, t), pitch: null, tune: null, verdict: null };
    if (out.struck) { this.melody.pluck(); this.chords.strum(t); this.picks.strum(t); this.grips.strum(t); } const loud = level > Math.max(0.0006, this.strums.room * 1.3);
    if (job.kind === 'together' || job.picking) { const now = this.tick % 2 === 0 && energies(buf, this.rate), mine = job.kind === 'together'; if (now) { out.verdict = this.grips.feed(now, mine ? job : null, t, this.rate); if (out.verdict === 'wrong') out.name = this.grips.name; this.picks.feed(now, null, [], t); if (mine) this.picks.live = false; } if (mine) { this.tick++; return out; } }
    if (job.kind === 'pick' || job.picking) { const now = this.tick++ % 2 === 0 && energies(buf, this.rate); if (now) { const v = this.picks.feed(now, job.want, job.among ?? [], t); if (job.kind === 'pick') out.verdict = v; } return out; }
    if (job.kind === 'wait') return out; if (job.kind === 'chord') { if (this.tick++ % 2 === 0) { const c = loud ? findChord(buf, this.rate, { ...job, tell }) : null; out.name = c?.name ?? null; out.verdict = this.chords.feed(out.name, job.want, t); } return out; }
    const now = job.kind === 'riff' && this.tick++ % 2 === 0 ? energies(buf, this.rate) : null, added = now && this.picks.feed(now, job.want, job.among, t); // two ways of listening: the pitch, and what a pluck added to the ringing
    if (loud) { const [f, clarity] = pitch(buf, this.rate) ?? this.det.findPitch(buf.subarray(buf.length - SHORT), this.rate); if (clarity > 0.86 && f > 60 && f < 1100) out.pitch = { hz: f, exact: 69 + 12 * Math.log2(f / 440), clarity, level }; }
    if (job.kind === 'tune') out.tune = this.tuner.feed(out.pitch, t); if (job.kind === 'note') out.verdict = this.melody.feed(out.pitch, job.want);
    if (job.kind === 'riff') { if (now) this.grips.last = now; const m = this.melody.feed(out.pitch, job.want); if (added === 'right' || m === 'right') { out.verdict = 'right'; this.picks.live = this.grips.live = false; Object.assign(this.melody, { done: job.want, fresh: false, held: 0 }); } else if (added === 'wrong') out.verdict = 'wrong'; } return out;
  }
}
export { WINDOW };
