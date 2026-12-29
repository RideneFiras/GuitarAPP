//! The heavy arithmetic of listening, called about 40 times a second. What it means is decided in src/ear.js.
//! The page writes the newest samples to `input()`, calls one of the two functions and reads the answer from `output()`.
//! The same calculations exist in JavaScript (src/chord.js and pitchy) for browsers without WebAssembly SIMD.
use core::arch::wasm32::*;
use std::f64::consts::PI;

const WINDOW: usize = 8192;
const LOW: usize = 45;
const COUNT: usize = 42; // semitones 45 (A2) to 86 (D6)
const SHORT: usize = 4096; // samples used for the pitch
const FFT: usize = 2 * SHORT;
const LANES: usize = 4; // pairs of tones measured side by side

struct Listener {
    input: [f32; WINDOW],
    output: [f64; COUNT],
    hann: [f32; WINDOW],
    windowed: [f64; WINDOW],
    re: [f32; FFT],
    im: [f32; FFT],
    cos: [f32; FFT], // the turns for blocks of size 2h are at h..2h
    sin: [f32; FFT],
    likeness: [f64; SHORT],
    ready: bool,
}

static mut LISTENER: Listener = Listener {
    input: [0.0; WINDOW],
    output: [0.0; COUNT],
    hann: [0.0; WINDOW],
    windowed: [0.0; WINDOW],
    re: [0.0; FFT],
    im: [0.0; FFT],
    cos: [0.0; FFT],
    sin: [0.0; FFT],
    likeness: [0.0; SHORT],
    ready: false,
};

/// WebAssembly without threads has one caller at a time, and no exported function calls another.
fn listener() -> &'static mut Listener {
    let l = unsafe { &mut *core::ptr::addr_of_mut!(LISTENER) };
    if !l.ready {
        for (i, h) in l.hann.iter_mut().enumerate() {
            *h = (0.5 - 0.5 * (2.0 * PI * i as f64 / (WINDOW - 1) as f64).cos()) as f32;
        }
        for half in (0..FFT.trailing_zeros()).map(|b| 1usize << b) {
            for k in 0..half {
                let a = -PI * k as f64 / half as f64;
                l.cos[half + k] = a.cos() as f32;
                l.sin[half + k] = a.sin() as f32;
            }
        }
        l.ready = true;
    }
    l
}

#[no_mangle]
pub extern "C" fn input() -> *mut f32 {
    listener().input.as_mut_ptr()
}

#[no_mangle]
pub extern "C" fn output() -> *const f64 {
    listener().output.as_ptr()
}

/// Goertzel's method for eight tones at once: how strongly each frequency sounds in `x`.
fn tones(x: &[f64; WINDOW], freqs: &[f64; 2 * LANES], rate: f64) -> [f64; 2 * LANES] {
    let coef = freqs.map(|f| 2.0 * (2.0 * PI * f / rate).cos());
    let c: [v128; LANES] = core::array::from_fn(|i| f64x2(coef[2 * i], coef[2 * i + 1]));
    let (mut a, mut b) = ([f64x2_splat(0.0); LANES], [f64x2_splat(0.0); LANES]);
    for &s in x {
        let s = f64x2_splat(s);
        for i in 0..LANES {
            let t = f64x2_sub(f64x2_add(s, f64x2_mul(c[i], a[i])), b[i]);
            b[i] = a[i];
            a[i] = t;
        }
    }
    core::array::from_fn(|k| {
        let of = |v: v128| if k % 2 == 0 { f64x2_extract_lane::<0>(v) } else { f64x2_extract_lane::<1>(v) };
        let (a, b) = (of(a[k / 2]), of(b[k / 2]));
        (a * a + b * b - coef[k] * a * b).max(0.0).sqrt()
    })
}

/// Energy at each semitone, forgiving about 20 cents of mistuning either way.
#[no_mangle]
pub extern "C" fn energies(rate: f64) {
    let l = listener();
    for i in 0..WINDOW {
        l.windowed[i] = (l.input[i] * l.hann[i]) as f64;
    }
    // Low semitones are already wide in a short window; the others are measured on both sides.
    let (mut freqs, mut owner, mut n) = ([0.0; 2 * COUNT + 2 * LANES], [0usize; 2 * COUNT], 0);
    for k in 0..COUNT {
        let f = 440.0 * 2f64.powf(((LOW + k) as f64 - 69.0) / 12.0);
        let around: &[f64] = if f < 330.0 { &[1.0] } else { &[0.991, 1.009] };
        for r in around {
            freqs[n] = f * r;
            owner[n] = k;
            n += 1;
        }
    }
    l.output = [0.0; COUNT];
    for from in (0..n).step_by(2 * LANES) {
        let some: [f64; 2 * LANES] = core::array::from_fn(|i| freqs[from + i]);
        for (i, e) in tones(&l.windowed, &some, rate).into_iter().enumerate() {
            if from + i < n {
                let out = &mut l.output[owner[from + i]];
                *out = out.max(e);
            }
        }
    }
}

fn fft(re: &mut [f32; FFT], im: &mut [f32; FFT], cos: &[f32; FFT], sin: &[f32; FFT]) {
    let bits = FFT.trailing_zeros();
    for i in 0..FFT {
        let j = i.reverse_bits() >> (usize::BITS - bits);
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }
    let mut half = 1;
    while half < FFT {
        let (c, s) = (&cos[half..2 * half], &sin[half..2 * half]);
        for (re, im) in re.chunks_exact_mut(2 * half).zip(im.chunks_exact_mut(2 * half)) {
            let ((r0, r1), (i0, i1)) = (re.split_at_mut(half), im.split_at_mut(half));
            if half < 4 {
                for k in 0..half {
                    let (x, y) = (r1[k] * c[k] - i1[k] * s[k], r1[k] * s[k] + i1[k] * c[k]);
                    (r1[k], i1[k]) = (r0[k] - x, i0[k] - y);
                    (r0[k], i0[k]) = (r0[k] + x, i0[k] + y);
                }
                continue;
            }
            let ours = r0.chunks_exact_mut(4).zip(i0.chunks_exact_mut(4)).zip(r1.chunks_exact_mut(4).zip(i1.chunks_exact_mut(4)));
            for (((r0, i0), (r1, i1)), (c, s)) in ours.zip(c.chunks_exact(4).zip(s.chunks_exact(4))) {
                let (c, s, a, b) = (four(c), four(s), four(r1), four(i1));
                let x = f32x4_sub(f32x4_mul(a, c), f32x4_mul(b, s));
                let y = f32x4_add(f32x4_mul(a, s), f32x4_mul(b, c));
                let (p, q) = (four(r0), four(i0));
                put(r1, f32x4_sub(p, x));
                put(i1, f32x4_sub(q, y));
                put(r0, f32x4_add(p, x));
                put(i0, f32x4_add(q, y));
            }
        }
        half *= 2;
    }
}

fn four(x: &[f32]) -> v128 {
    assert!(x.len() == 4);
    unsafe { v128_load(x.as_ptr() as *const v128) }
}

fn put(x: &mut [f32], v: v128) {
    assert!(x.len() == 4);
    unsafe { v128_store(x.as_mut_ptr() as *mut v128, v) }
}

/// McLeod's pitch method on the newest SHORT samples. Writes the frequency in Hz and its clarity, 0 to 1; both 0 when there is no pitch.
#[no_mangle]
pub extern "C" fn pitch(rate: f64) {
    let l = listener();
    let x = &l.input[WINDOW - SHORT..];
    l.output[0] = 0.0;
    l.output[1] = 0.0;
    l.im = [0.0; FFT];
    for i in 0..FFT {
        l.re[i] = if i < SHORT { x[i] } else { 0.0 };
    }
    fft(&mut l.re, &mut l.im, &l.cos, &l.sin);
    for i in 0..FFT {
        l.re[i] = (l.re[i] * l.re[i] + l.im[i] * l.im[i]) / FFT as f32;
        l.im[i] = 0.0;
    }
    fft(&mut l.re, &mut l.im, &l.cos, &l.sin); // the spectrum is real and even, so forwards and backwards are the same

    // From autocorrelation to a likeness between -1 and 1 for every shift.
    let mut m = 2.0 * l.re[0] as f64;
    for i in 0..SHORT {
        l.likeness[i] = if m > 0.0 { 2.0 * l.re[i] as f64 / m } else { 0.0 };
        m -= (x[i] as f64).powi(2) + (x[SHORT - 1 - i] as f64).powi(2);
    }
    let n = &l.likeness;

    // The highest point between each upward and the next downward crossing; the first one that is nearly the highest wins.
    let peaks = |found: &mut dyn FnMut(usize) -> bool| {
        let (mut best, mut rising) = (0usize, false);
        for i in 1..SHORT - 1 {
            if n[i - 1] <= 0.0 && n[i] > 0.0 {
                rising = true;
                best = i;
            } else if n[i - 1] > 0.0 && n[i] <= 0.0 {
                if rising && found(best) {
                    return;
                }
                rising = false;
            } else if rising && n[i] > n[best] {
                best = i;
            }
        }
    };
    let (mut top, mut first) = (0.0f64, 0usize);
    peaks(&mut |i| {
        top = top.max(n[i]);
        false
    });
    peaks(&mut |i| {
        if n[i] >= 0.9 * top {
            first = i;
        }
        first > 0
    });
    if first == 0 {
        return;
    }
    let (a, b, c) = (n[first - 1], n[first], n[first + 1]);
    let bend = a - 2.0 * b + c;
    let off = if bend == 0.0 { 0.0 } else { 0.5 * (a - c) / bend };
    l.output[0] = rate / (first as f64 + off);
    l.output[1] = (b - 0.25 * (a - c) * off).min(1.0);
}
