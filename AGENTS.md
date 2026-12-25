# AGENTS

- Keep the page minimal: the tree, one hint and one sound button. Add other controls only when asked.
- The show runs tree, scatter, heart and back. Shapes are attributes on the GPU, so add a shape there instead of moving objects in JavaScript.
- The aurora stays in the sky while the tree turns. Dim it behind the heart so the shape stays readable.
- Any finger movement over 8 px is a swipe, in every direction. Only a still tap changes the shape.
- Synthesize all sound. Do not add recordings, and arrange only public domain music.
- Keep the build a single HTML file with no third-party requests or analytics. The three.js license must stay in it.
- `dist/` is generated and not committed. Pushing changes to the source on `main` builds and publishes to GitHub Pages.
- `node build.mjs --debug` writes `dist-debug/`, where `dbg.step(seconds)` advances the show without real time. Add `#live` to the address to run it normally.
- Before merging, check every shape at desktop and mobile widths, sound on and off, and look for console errors.
