# again

You used to play. Pick it up again.

A phone-first guitar companion for people who still own a guitar and have not touched it in years. Tune it, choose a song you love, and play it at your level: single notes, easy chords, then the full version.

**Status: early version.** [Open it on your phone](https://guitarapp-preview.vercel.app), then Share > Add to Home Screen.

## What works today

- A guitar neck drawn in WebGL, with strings you can pull, pluck and strum
- Six traditional songs, as single notes, easy chords or both, depending on the song
- "Hear it" plays a song on the neck before you try it
- A tuner, and a microphone mode that follows your guitar: melodies note by note, chords strum by strum
- Your place in each song is remembered on the device, and across devices if you sign in with Google

Chord listening is tested with synthesized strings, not yet with a real guitar in a real room.

## Planned

Songs from a Spotify playlist or an artist name, full versions, speed and loop controls.

## Run it

```bash
npm install
npm run dev     # http://127.0.0.1:5280
npm test        # song data
npm run check   # behaviour checks in a browser, with npm run dev running
```

The first three design studies are in `concepts/`.

Sign-in and progress use Supabase. The table and its access rules are in `supabase/migrations/`; the keys in `src/account.js` are public ones.

Research on open-source building blocks and song data is in [docs/RESEARCH.md](docs/RESEARCH.md).
