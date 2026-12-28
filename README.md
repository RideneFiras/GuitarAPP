# again

You used to play. Pick it up again.

A phone-first guitar companion for people who still own a guitar and have not touched it in years. Tune it, choose a song you love, and play it at your level: single notes, easy chords, then the full version.

**Status: early prototype.** [Try it on your phone](https://ridenefiras.github.io/GuitarAPP/): pull a string, sweep across all six, or press *Listen to my guitar* and play a real one.

## What works today

- A guitar neck drawn in WebGL, with strings you can pull, pluck and strum
- Plucked-string sound generated in the browser
- Microphone pitch detection for tuning and for following a melody
- One song, *Ode to Joy*, note by note

## Planned

Google sign-in and saved progress (Supabase), songs from a Spotify playlist or an artist name, easy chords and full versions, home-screen install.

## Run it

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5280/concepts/tension/index.html. The first three design studies are next to it: `concepts/a.html`, `b.html` and `c.html`.

Research on open-source building blocks and song data is in [docs/RESEARCH.md](docs/RESEARCH.md).
