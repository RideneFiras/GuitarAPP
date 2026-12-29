# again

You used to play. Pick it up again.

A phone-first guitar companion for people who still own a guitar and have not touched it in years. Tune it, choose a song you love, and play it at your level: single notes, easy chords, then the full version.

**Status: early version.** [Open it on your phone](https://guitarapp-preview.vercel.app), then Share > Add to Home Screen.

## What works today

- A guitar neck drawn in WebGL, with strings you can pull, pluck and strum
- Songs from your Spotify playlists, a search or a link. The room takes the colour of the cover
- Choose a song and the app finds out how it goes: it looks up the chart in [Chordonomicon](https://arxiv.org/abs/2410.22046) and listens to the song's public preview, on the device, to work out the chords, their timing and the capo
- Notes fall down the strings to a line and wait until you play the right one. With a recording, each right chord plays the song on to the next change
- A switch for playing without a capo
- The real guitar part of a song, for accounts that may read them: the main riff first, then the whole part in stretches of 8 bars. Single notes and double notes are followed one by one, also while other strings ring on. Browse by genre, artist and difficulty, or search
- Three more levels: picking (note by note with the chord held), easy chords (with a capo when that helps) and the chords as written. Listen plays it for you
- Six traditional songs to start with
- A tuner that listens all the time and follows the peg as you turn it, and playing that follows your guitar: melodies note by note, chords strum by strum
- Your songs and your place in them are kept on the device, and across devices if you sign in with Google

Chord listening is tested with synthesized strings, not yet with a real guitar in a real room. While the Spotify app is on Spotify's Personal tier, only five people can connect.

**Test mode** (person icon, off by default) records the microphone while the app listens and logs what it heard, to improve the listening with real guitars.

## Planned

Speed and loop controls.

## Chord data

Charts come from Chordonomicon (Kantarelis et al., 2024) through copies on Hugging Face marked CC BY-NC 4.0, so this app is for non-commercial use. Previews come from Apple's public search. `scripts/score-transcribe.mjs` compares the listening with known charts: on 32 songs, a median of 98% of beats fell on a chord from the song's chart (this checks the chord, not its exact moment).

## Guitar parts

`scripts/parts/` turns an archive of MIDI files into guitar parts: it picks the part worth playing, works out where to hold it with the least movement of the hand, finds the phrase that repeats and rates the difficulty. The app compares each part with the recording and leaves it out when the key differs.

The songs belong to their writers, so **no parts are in this repository**. They live in a private table that only listed accounts can read (`supabase/migrations/20261229200000_parts.sql`). To use your own files:

```bash
node scripts/parts/build.mjs archive.tar.gz parts.jsonl
```

The hearing is tested with synthesized strings through a simulated phone microphone: over 32 riffs, about nine in ten notes counted on the first strike. Low power chords are the hardest.

## Run it

```bash
npm install
npm run dev     # http://127.0.0.1:5280
npm test        # song data
npm run check   # behaviour checks in a browser, with npm run dev running
node scripts/touch.mjs   # finger scrolling on a slowed-down phone
```

The first three design studies are in `concepts/`.

Sign-in and progress use Supabase. The table and its access rules are in `supabase/migrations/`; the keys in `src/account.js` and `src/spotify.js` are public ones.

Research on open-source building blocks and song data is in [docs/RESEARCH.md](docs/RESEARCH.md).
