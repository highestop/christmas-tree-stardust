# Christmas Tree Stardust

A 3D Christmas tree in your browser. Tap it and it bursts into gifts and stardust, gathers into a beating heart, then becomes a tree again, all to a music box playing "Silent Night".

**[Open the tree](https://highestop.github.io/christmas-tree-stardust/)**

![A Christmas tree with a glowing star, colorful ornaments and a ring of presents](./docs/tree.jpg)

![Glowing particles forming a heart among floating gifts](./docs/heart.jpg)

## Controls

Sound starts with your first tap, because browsers block it until then. The show also runs on its own.

| Input | Action |
| --- | --- |
| Tap, `Space` or `Enter` | Next shape |
| Drag, `←` or `→` | Spin |
| Scroll or pinch | Zoom |
| Speaker button or `M` | Music on or off |

It works on desktop and mobile, and lowers its resolution when a device cannot keep up.

## How It Works

- **One small page**: everything is in a single HTML file, with no trackers and no third-party requests.
- **Particles on the GPU**: every spark, gift and pine needle knows its place in each shape, and shaders move it between them. See `src/shaders.js`.
- **Music without recordings**: notes, chords, bells and heartbeats are synthesized with Web Audio. The star on top glows with the melody. See `src/music.js`.

## Run Locally

```bash
npm ci
npm run preview
```

Then open `http://127.0.0.1:4173`. This needs Node.js and Python 3.

## Feedback

Report a problem or share an idea in [Issues](https://github.com/highestop/christmas-tree-stardust/issues). Please leave out personal information. Pull requests are limited to collaborators.

## License

The code uses the [MIT License](./LICENSE). It is built with [three.js](https://github.com/mrdoob/three.js), also under the MIT License. "Silent Night" (Franz Xaver Gruber, 1818) is in the public domain, and this arrangement is part of the project.

The look was inspired by a short video of an interactive particle Christmas tree. No footage or audio from it is used.
