# Christmas Tree Stardust

A 3D Christmas tree under a moving aurora, in your browser. Tap it and it bursts into gifts and stardust, gathers into a beating heart, then becomes a tree again, all to a music box playing "Silent Night".

**Open the tree: [GitHub Pages](https://highestop.github.io/christmas-tree-stardust/) · [Okou Site](https://christmas-tree-stardust.okou.app/)**

![A Christmas tree with a glowing star and a ring of presents, under a green and violet aurora](./docs/tree.jpg)

![Glowing particles forming a heart among floating gifts](./docs/heart.jpg)

## Controls

Sound starts with your first tap, because browsers block it until then. The show also runs on its own.

| Input | Action |
| --- | --- |
| Tap, `Space` or `Enter` | Next shape |
| Swipe or drag sideways, `←` or `→` | Turn the tree |
| Swipe or drag up and down, `↑` or `↓` | Look from higher or lower |
| Scroll or pinch | Zoom |
| Speaker button or `M` | Music on or off |

It works on desktop and mobile, and lowers its resolution when a device cannot keep up.

## How It Works

- **One small page**: everything is in a single HTML file, with no trackers and no third-party requests.
- **Particles on the GPU**: every spark, gift and pine needle knows its place in each shape, and shaders move it between them. See `src/shaders.js`.
- **Aurora in one shader**: three curtains of light, each with a bright lower edge and rays that fade from green to violet.
- **Music without recordings**: notes, chords, bells and heartbeats are synthesized with Web Audio. The star on top glows with the melody. See `src/music.js`.

## Run Locally

```bash
npm ci
npm run preview
```

Then open `http://127.0.0.1:4173`. This needs Node.js and Python 3.

## Feedback

Report a problem or share an idea in [Issues](https://github.com/highestop/christmas-tree-stardust/issues). Please leave out personal information. Pull requests are limited to collaborators.

## Disclaimer

This project is created strictly for personal entertainment and non-commercial use. The look was inspired by short videos of interactive Christmas trees; no footage or audio from them is used. If any content infringes on your rights, please open an [issue](https://github.com/highestop/christmas-tree-stardust/issues) for prompt removal.

## License

The code uses the [MIT License](./LICENSE). It is built with [three.js](https://github.com/mrdoob/three.js), also under the MIT License. "Silent Night" (Franz Xaver Gruber, 1818) is in the public domain, and this arrangement is part of the project.
