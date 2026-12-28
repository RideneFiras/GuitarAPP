# Research notes

Checked 2026-12-28.

## Building blocks

| Need | Choice | Licence | Notes |
| --- | --- | --- | --- |
| Pitch detection (tuner, single notes) | pitchy | MIT | McLeod pitch method. pitchfinder is GPL v3, so it is avoided. |
| Tab files and playback | alphaTab | MPL-2.0 | Reads Guitar Pro and MusicXML, has a built-in synthesizer. |
| Chord shapes | tombatossals/chords-db | MIT | Fret and finger positions. |
| Notes from a recording | spotify/basic-pitch-ts | Apache-2.0 | Runs in the browser. Quality on full mixes still has to be tested. |
| Chords from a recording | lv-chordia, ChordMiniApp | MIT | Need a Python server. Later option. |

Similar open-source product: tablatures/tablatures (MPL-2.0).

## Where the notes come from

Spotify gives song names and artists, never how to play them.

- **Chordonomicon** (666,000 progressions with Spotify IDs) would be the ideal match, but its authors have marked it "temporarily not available". Copies on Hugging Face carry conflicting licences, so they are not used. Check again later.
- **ChoCo** (chord corpus): most subsets are CC BY 4.0, three are CC BY-NC-SA. Check each subset before use.
- Public-domain melodies can be arranged and shipped with the app.
- Users can open their own Guitar Pro or MusicXML files.

Song data therefore sits behind one interface, so sources can be added or swapped.

## Spotify limits

Development Mode needs a Premium owner, allows one client ID per developer and up to five authorised users. Playlist tracks moved to `/items`; search returns at most 10 results per request.
Source: https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide
