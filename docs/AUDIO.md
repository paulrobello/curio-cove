# Curio Cove audio

Original, deliberately restrained game sounds. Six effects and one looping full-mix instrumental are playable from the public asset directory. Nothing here recreates or refers to an existing song, melody, artist, recording or soundtrack.

## Source provenance

Generated 2026-12-28 UTC using paid ElevenLabs and Suno accounts. Original generator outputs and detailed provenance are retained separately. [ElevenLabs terms](https://elevenlabs.io/terms-of-use) · [Suno terms](https://suno.com/terms).

Unmodified provider originals and exact settings live under ignored `asset-sources/audio/`, not in the game web bundle. Keep this source directory backed up separately. SFX uses ElevenLabs `eleven_text_to_sound_v2`, MP3 44.1 kHz 128 kbps; original cue prompts used influence 0.6, with one newly generated sort revision using 0.85. Prompts and exact mastering commands are in `elevenlabs/prompts.json` and `elevenlabs/*.mastering.json`. Effects are mono folded, trimmed, gently peak adjusted and given short fades where needed; no upsampling or lossy re-encoding of the short runtime WAV. The generated tap and completion sources reach full-scale peaks; runtime output is safely below clipping.

Suno: **Curio Cove - A Little Clearing**. Original instrumental, V6.1 Advanced, two-minute target, Weirdness 22, Style Influence 78. One generation pair; selected source archived. Full-mix WAV original (119.44s, 48 kHz stereo, PCM16) retained alongside default M4A.

Style prompt:
> Original instrumental background music for a relaxed illustrated puzzle game, warm coastal afternoon, gently curious and reassuring. Delicate felt piano, soft nylon string guitar plucks, muted kalimba accents, quiet brushed wooden percussion and airy upright bass. 76 BPM, even 4/4, light swing. A simple unhurried repeating harmonic cycle with restrained, small variations, no pronounced melody, no dramatic change or solo. Low density, consistent warmth and dynamic level, leave space for short sorting and reward cues. Instrumental only. Start directly in a steady flow; same musical energy at end, natural loop-ready phrase, no intro, finale or fade. Approximately two minutes.

Exclude: vocals, singing, lyrics, spoken word, choir, loud drums, sharp synthetic leads, dramatic crescendos, key changes, tempo changes, fade-out, breakdown.

Mastering: remove the generated final fade by cropping to 116.80s; apply -4 dB; fold tail over head using 1.25s equal-power crossfade via `create-game-audio-assets/scripts/repair-loop.py`. Encode clean 44.1 kHz stereo MP3 with libmp3lame 112 kbps. The resulting 115.55s loop has no measured interior dropout, clean wrap, 3.9 dB head/tail RMS difference, 0.5 dB excess mono-fold cancellation. This is a signal-level screening, not a claim that the musical phrasing passes a human listening review.

## Revision: single soft collection click

The previous successful-sort sound had multiple distinct transients, perceived as a ratchet. On 2026-12-28 UTC, generated one original replacement with ElevenLabs v2, 0.5 s request, prompt influence 0.85, MP3 44.1 kHz. The prompt requests one rounded dry ceramic-button click, no repeated mechanical sounds, music or ambience. Mono-fold, linear -0.923 dB gain, 0.15 ms startup fade and 25 ms ending fade produce a 180 ms PCM16 mono one-shot peaking at -10 dBFS. The decoded source has a single strong attack with rapid decay, unlike v1's repeating contact peaks. Playback on the intended device with music remains an owner audition gate.

Exact prompt and mastering recipe in ignored source record `asset-sources/audio/elevenlabs/sort-click-v2.mastering.json`; original v1 source and runtime remain preserved outside the public bundle. Filename and existing engine/UI cue mapping are unchanged; no gameplay, music or other SFX modifications.

## Runtime manifest (all decoded successfully)

| File | Cue | Duration | Bytes | Peak dBFS |
|---|---|---:|---:|---:|
| tap.wav | tactile tap | 0.22s | 19,482 | -9 |
| sort.wav | one soft tidy ceramic click for successful sort | 0.18s | 15,954 | -10 |
| basket.wav | bucket complete | 0.98s | 86,514 | -9 |
| complete.wav | level complete | 1.76s | 155,310 | -8.8 |
| blocked.wav | gentle unavailable action | 0.40s | 35,358 | -15 |
| hint.wav | clue sparkle | 0.62s | 54,762 | -12 |
| music.mp3 | instrumental loop | 115.55s | 1,618,695 | -8.1 |

All cues total 1,986,075 bytes; exact file hashes below. All runtime mono/stereo compatibility checks passed; small cues use uncompressed PCM16 for reliable quick decode. MP3 chosen for iPhone Safari compatibility and small download. Relative paths `audio/<filename>` use Vite base URL and can be cached by PWA once served. Music gain and SFX gain are independent normalized 0–1; zero is mute. No automatic provider calls in application. User gesture unlocks Web Audio; assets fetch/decode lazily and silently fail if unavailable. Music uses a decoded buffer source loop rather than timer scheduling, and repeated calls do not spawn multiple tracks. Cues are rate-limited, stale sound requests dropped. User/device auditory review remains recommended.

### SHA-256: provider originals
```
576d6da951576788f30782251c3487a4efe84aea65b2710da99035f4731d6288  asset-sources/audio/elevenlabs/basket.mp3
bdbdbdc655e7d4c7e5eb7513c627013923641cfc4dfb2d3fd0363ef7c2dba265  asset-sources/audio/elevenlabs/blocked.mp3
785ec3dded38c7e9ace1e6c1b17cef707cb7662ee6abfab8daf7ffa8b581dbc9  asset-sources/audio/elevenlabs/complete.mp3
93cd135e1ecd29d66a7df4db020acf6e297ea16c135fa1f8ad18dcd13498be2d  asset-sources/audio/elevenlabs/hint.mp3
fc66d589accba3fe833dd72fef6f59185a89393eb97edddf635f3ea65271f58f  asset-sources/audio/elevenlabs/sort.mp3
52772c8084c818a0175a3ff433a76e7c4679c1a131abee88d64642d62bdacab2  asset-sources/audio/elevenlabs/sort-click-v2.mp3
a1f4a36245802426114cbb015c9f1a8a241f905843c65a5f2c8466e30727a7a9  asset-sources/audio/elevenlabs/tap.mp3
325d3b93d7d13ccb2e5906c3d6ba5f24359ddeb28ae9c8c2523d9931b5ff6a1a  asset-sources/audio/suno/original.m4a
79c66d54e93f32db05d50e504adb0f45af80dfe3c8f4123d478635608b9c4f42  asset-sources/audio/suno/original.wav
```

### SHA-256: runtime files
```
a8af272998def8a4ed4cc1a85e64e69c56f1774c0b521f84ab383e662a82399a  public/audio/basket.wav
8d466e85c9475da348e4af33d4109be3e2250dcfd1264ba3fcdfe4bbeea34d6a  public/audio/blocked.wav
889711d0f354ded01f229e1959b3580e4a7aca2503f3839cb18c6b6e3d9a482d  public/audio/complete.wav
4da29868636f4a8ce5df8b21ac6e09e4d1c3435accc9e6b16275f365ac0fb13f  public/audio/hint.wav
834a2f09200576e923979ccea8310e36163a878eda788e1a61ee8eb077d9d473  public/audio/music.mp3
916a12945be569c0344be5fb977ab4513b53346e6ec2717dd351e185350f4f42  public/audio/sort.wav
18b4d290ef73fed1548fa874a8d7da7956453666cc66f66a34754d4a2cd74760  public/audio/tap.wav
```

## Runtime smoke test

TypeScript `bun run typecheck` passed. Isolated headless Chromium test served the real module and audio files at a local Vite URL: importing did not create an AudioContext; a real button click unlocked and decoded music and SFX; duplicate start was deduplicated (one active loop); separate controls reached gains 0.0 and 0.25; there were two SFX starts and zero unhandled errors; stop and a later gesture restarted exactly one loop. Signal-level loop/mono tests passed. Safari/iPhone listening and perceived musical transition are not asserted by the automated results.
