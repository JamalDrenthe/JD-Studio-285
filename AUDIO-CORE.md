# JD Studio 285 browser DAW core proof

Standalone, dependency-free integration option. This is not a site deployment or
proof of Suno integration. It does not import JS/server packages or send audio
anywhere. The browser decodes mono/stereo files it supports; the demo enforces
20 MiB per file and 30 seconds per decoded sample.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
# Open http://127.0.0.1:8080
node --test daw-core.test.mjs
PLAYWRIGHT_MODULE=/path/to/playwright-core CHROMIUM=/path/to/chromium node chromium.test.mjs
```

The demo plays a single 16-step pattern then stops; changes affect subsequent
plays/exports. It accepts a user sample, supports level, stereo pan and a
low-pass control, and makes a downloadable stereo 44.1 kHz PCM16 WAV. The engine
supports up to eight tracks and eight bars. Export uses the same Web Audio graph
and includes the last sample's tail. Mix uses simple headroom plus clipping
protection on WAV conversion, not automated gain matching, limiting or mastering.

Integration points in `daw-core.mjs`: `decodeSample(ctx, file)` → `patternPlan` →
`schedulePattern(ctx, plan, start, destination?)` or `renderPattern(plan)` →
`wav16(rendered)`. Trigger AudioContext resume in a user gesture. To integrate
into a running production engine, reuse its existing audio context and replace
the demo UI; integrate only after inspecting its timeline, playback ownership,
clip trim/read policies and persistence. No VST, plugin hosting, Suno, owned
sample packs, account sync, microphone, a continuous transport or production
limits tested here.
