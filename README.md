<p align="center">
  <a href="https://guitarapp-preview.vercel.app"><img src="docs/screens/hero.png" alt="again. You used to play. Pick it up again. Three phones show the page of a song from Spotify, a riff being played and a list of Spotify playlists."></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Rust-000000?style=for-the-badge&logo=rust&logoColor=white" alt="Rust">
  <img src="https://img.shields.io/badge/WebAssembly-654FF0?style=for-the-badge&logo=webassembly&logoColor=white" alt="WebAssembly">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript">
  <img src="https://img.shields.io/badge/WebGL2-990000?style=for-the-badge&logo=webgl&logoColor=white" alt="WebGL2">
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Supabase-1F1F1F?style=for-the-badge&logo=supabase&logoColor=3FCF8E" alt="Supabase">
  <img src="https://img.shields.io/badge/Spotify_API-1DB954?style=for-the-badge&logo=spotify&logoColor=white" alt="Spotify API">
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest">
  <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel">
</p>

<p align="center"><b><a href="https://guitarapp-preview.vercel.app">Open the app</a></b> on your phone, then Share > Add to Home Screen.</p>

# again

There is a guitar in the corner of your room. You knew a few songs once. **again** gets you from there to playing something you love, without videos to pause or tab to decode.

**Connect your Spotify and pick from your own playlists.** The app finds the chords. The notes fall down the strings and stop at the line. Play the right one and the song moves on. Play a wrong one and it waits for you.

<img src="docs/screens/play.gif" width="300" align="right" alt="Notes of Für Elise fall down the strings, turn green when they are played, and one wrong string makes the note shake red.">

### It listens

The phone's microphone hears your guitar: single notes, double notes and chords, even while other strings are still ringing. The sound stays on your phone. No guitar at hand? Tap the falling notes.

### It waits

No tempo to chase. The next note stays on the line until you have played it, and if you are stuck the app plays it for you.

### The song plays along

On chords, every right strum plays the real recording up to the next change, so it is your hands that keep the song going.

### Bring your own songs

Connect Spotify and choose from your playlists. The app finds the chords by itself and suggests a capo if you have one, or does without if you don't.

<br clear="right">

## A look around

| Bring your playlists | Keep your songs | Pick a level | Strum along |
| --- | --- | --- | --- |
| <img src="docs/screens/playlists.png" width="170" alt="Spotify playlists with their covers, ready to choose songs from"> | <img src="docs/screens/yours.png" width="170" alt="A list of saved songs with their album covers"> | <img src="docs/screens/cover.png" width="170" alt="Song page for Alright by Kendrick Lamar, with levels and a Play button"> | <img src="docs/screens/strum.png" width="170" alt="An E minor chord waiting to be strummed, with the fingers shown on the neck"> |
| Straight from Spotify | On every device you sign in to | From one string to the way it was written | The next chord waits for you |

| Find something new | Learn the riff | Play it | Tune up |
| --- | --- | --- | --- |
| <img src="docs/screens/browse.png" width="170" alt="Coloured tiles for each genre under a search field"> | <img src="docs/screens/song.png" width="170" alt="Song page for Für Elise with the main riff written as tab"> | <img src="docs/screens/riff.png" width="170" alt="Notes of Für Elise falling towards the line"> | <img src="docs/screens/tuner.png" width="170" alt="Tuner showing the A string in tune"> |
| By genre, artist or difficulty | The main riff first, then short sections | Right notes move the song on | Follows the peg while you turn it |

The playlists and songs are from a real account; the riff is public-domain music. The library of guitar parts is private, see [Guitar parts](#guitar-parts); everything else is open to anyone, and six traditional songs are built in.

## How it works

**The neck** is drawn in WebGL. The strings can be pulled, plucked and strummed, and they sound through plucked-string synthesis, not samples.

**Hearing a guitar through a phone** is the hard part, because phone microphones lose most of the low strings. A single note is recognised by its pitch and by what the pluck added to the strings already ringing. Notes played together are compared with the shape you were asked for, the same shape a few frets away and the other shapes in the song. The arithmetic runs in Rust, compiled to WebAssembly (`listen/`), about 40 times a second and in under a millisecond each time on a laptop.

**Finding the chords** takes two sources. The app looks up the song in [Chordonomicon](https://arxiv.org/abs/2410.22046), an open collection of chord charts, and listens to its public 30-second preview on the device to work out the key, the timing and the capo. Without a chart, the chords come from the preview alone.

**Your songs and progress** stay on the phone. Sign in with Google and they follow you to other devices, through Supabase.

| What was measured | Result |
| --- | --- |
| Riffs: notes accepted on the first strike, 32 riffs | about 9 in 10 |
| Chords heard in recordings, 32 songs | a median of 98% of beats on a chord from the song's chart |

The riff test uses synthesized strings through a simulated phone microphone. **It has not been measured with a real guitar yet**, and low power chords are the weakest spot. The chord test checks which chord was heard, not its exact moment.

## Technology

| Part | Made with | Why |
| --- | --- | --- |
| Listening | **Rust**, compiled to WebAssembly with SIMD | Finds the ringing notes about 7 times faster than the same sums in JavaScript, and the pitch twice as fast |
| Guitar neck and falling notes | WebGL2 and canvas | The graphics chip does the drawing |
| Sound | Web Audio, plucked-string synthesis | No samples to download |
| Chords from a recording | JavaScript in a web worker | Runs on the device, away from the screen |
| App | Plain JavaScript modules and Vite, no framework | Small, opens fast, installs from the browser |
| Accounts, progress, songs | Supabase: Postgres with row level security, Google sign-in | Everyone can only read their own rows |
| Songs and playlists | Spotify Web API with PKCE | No secret in the app |
| Checks | Vitest and Playwright | A simulated guitarist plays through a simulated phone microphone |

The speeds were measured on a laptop. Browsers that cannot run the Rust part use the JavaScript version, and a test keeps the two in agreement.

## Status

An early version, made by [Firas Ridene](https://github.com/RideneFiras). Next up: measuring with real guitars, then speed and loop controls. While the Spotify connection is in Spotify's development tier, only five people can use that part.

## Run it

```bash
npm install
npm run dev              # http://127.0.0.1:5280
npm test                 # unit tests, including the pretend guitar player
npm run check            # behaviour checks in a browser, with npm run dev running
node scripts/listen.mjs  # only after changing listen/, needs Rust with wasm32-unknown-unknown
node scripts/screens.mjs # takes the riff and tuner pictures again
```

The JavaScript pitch detection is [pitchy](https://github.com/ianprime0509/pitchy). The keys in `src/account.js` and `src/spotify.js` are public ones; access rules live in `supabase/migrations/`.

## Guitar parts

`scripts/parts/` turns an archive of MIDI files into guitar parts. It picks the part worth playing, works out where to hold it with the least movement of the hand, finds the phrase that repeats and rates the difficulty. The app compares each part with the recording and leaves it out when the key differs.

The songs belong to their writers, so no parts are in this repository. They live in a private table that only listed accounts can read (`supabase/migrations/20261229200000_parts.sql`). With your own files:

```bash
node scripts/parts/build.mjs archive.tar.gz parts.jsonl
```

<details>
<summary><b>Data, privacy and research</b></summary>

- Chord charts come from Chordonomicon (Kantarelis et al., 2024), through copies on Hugging Face marked CC BY-NC 4.0, so this app is for non-commercial use. Listed accounts get them from a packed private table instead (`scripts/charts.mjs`), which does not depend on Hugging Face being up. Previews come from Apple's public search, and from Deezer's when Apple does not have the song.
- Test mode, off by default, records the microphone, logs what the app heard and sends both to the developer, to improve the listening. The [privacy page](https://guitarapp-preview.vercel.app/privacy.html) says what is kept and where.
- Notes on open-source building blocks and song data are in [docs/RESEARCH.md](docs/RESEARCH.md). The first three design studies are in `concepts/`.

</details>

<sub>Not affiliated with or endorsed by Spotify, Google, Apple, Deezer or Hugging Face.</sub>
