# again

You used to play. Pick it up again.

A phone-first guitar companion for people who still own a guitar and have not touched it in years. Tune it, choose a song you love, and play it at your level: single notes, easy chords, then the full version.

**Status: early version.** [Open it on your phone](https://guitarapp-preview.vercel.app), then Share > Add to Home Screen.

## What works today

- A guitar neck drawn in WebGL, with strings you can pull, pluck and strum
- Songs from your Spotify playlists, a search or a link. The room takes the colour of the cover
- Paste any chord sheet: the app keeps only the chord names and makes three levels, bass notes, easy chords (with a capo when that helps) and the chords as written
- Six traditional songs to start with
- A tuner that listens all the time and follows the peg as you turn it, and playing that follows your guitar: melodies note by note, chords strum by strum
- Your songs and your place in them are kept on the device, and across devices if you sign in with Google

Chord listening is tested with synthesized strings, not yet with a real guitar in a real room. While the Spotify app is on Spotify's Personal tier, only five people can connect.

**Test mode** (person icon, off by default) records the microphone while the app listens and logs what it heard, to improve the listening with real guitars.

## Planned

Tab files, speed and loop controls, working out the chords of a song by listening to it.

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
