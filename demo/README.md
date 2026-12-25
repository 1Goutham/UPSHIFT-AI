# Upshift AI film

A 15 s product film (1920x1080, 60 fps, with sound), built entirely in code. One continuous shot over a bed of 57,600 moving pins: the pins form the prompt, the token count and the chart, and the panel, word blocks and headline are solid objects that surface through it.

- `src/film.js`: timeline, camera path, captions, sound cues. `render(t)` draws the exact frame for any time.
- `src/bed.js`: the pin bed. Heights and shadows are computed one texel per pin, then drawn as one instanced mesh.
- `src/objects.js`: panel, word blocks, hammer, headline, robot.
- `sound.mjs`: the soundtrack, synthesised from the film's own cues, so every sound lands on its frame.
- `render.mjs`: renders frames with Playwright and encodes them with ffmpeg. Motion blur, depth of field and anti-aliasing come from averaging real sub-frames.

```bash
node demo/render.mjs                      # the film -> demo/upshift-demo.mp4 (resumes if interrupted)
node demo/render.mjs --stills 2.8,9.72    # review stills -> demo/out/ (also builds the bundle)
```

Finished frames are cached in `demo/out/frames`; delete that folder after changing the film. Settings: `SAMPLES` (sub-frames, default 8), `WORKERS` (default 2), `UPSHIFT_CHROMIUM_PATH`. Needs ffmpeg with libx264.

After the bundle is built, `film.html` also plays live in a browser with a GPU: space pauses, arrow keys scrub, a click restarts.

The 25 to 16 token count, the 7 gaps and "Intent kept" are what the product really returns for the prompts shown. The refined wording and the chart are illustrative.
