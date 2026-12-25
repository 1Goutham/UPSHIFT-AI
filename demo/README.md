# Upshift AI demo film

A 14.6 s product film (1920x1080, 60 fps, with sound), built in code.

- `film.html`: the film. A deterministic timeline, `render(t)` draws the exact frame for any time. Open it in a browser to watch it live: space pauses, arrow keys scrub, a click restarts.
- `sound.mjs`: the soundtrack, synthesised from the same cue list the film emits, so every sound lands on its frame.
- `render.mjs`: renders every frame with Playwright and encodes `upshift-demo.mp4` with ffmpeg.

```bash
node demo/render.mjs                      # full film -> demo/upshift-demo.mp4 (about 5 minutes)
node demo/render.mjs --stills 2.8,9.16    # review stills -> demo/out/
```

Set `UPSHIFT_CHROMIUM_PATH` if Playwright's own browser isn't installed. Needs ffmpeg with libx264.

The compression scene uses the product's real numbers: the prompt shown goes from about 25 to 16 tokens (36% fewer) with nothing lost, and "build me a cool website" really flags 7 gaps. The monthly savings figure in the bars scene is example data.
