// Compiles listen/ (Rust) and puts the result in src/listen.wasm.js, so building the app itself needs no Rust.
// Usage: node scripts/listen.mjs   (needs Rust with the wasm32-unknown-unknown target)
import { execFileSync } from 'node:child_process'; import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { homedir, tmpdir } from 'node:os'; import { join } from 'node:path';
const own = join(homedir(), '.cargo', 'bin'), PATH = existsSync(own) ? own + (process.platform === 'win32' ? ';' : ':') + process.env.PATH : process.env.PATH, target = join(tmpdir(), 'again-listen');
execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown', '--manifest-path', 'listen/Cargo.toml', '--target-dir', target], { stdio: 'inherit', env: { ...process.env, Path: PATH, PATH, RUSTFLAGS: '-C target-feature=+simd128' } });
const wasm = readFileSync(join(target, 'wasm32-unknown-unknown/release/listen.wasm')); writeFileSync('src/listen.wasm.js', `// Made by scripts/listen.mjs from listen/src/lib.rs. Do not edit.\nexport default '${wasm.toString('base64')}';\n`); console.log(wasm.length, 'bytes');
