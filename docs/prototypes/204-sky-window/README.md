# Sky window prototype (#204)

Open `index.html` in a browser. It needs a connection for three.js r128, astronomy-engine 2.1.19 and the fonts.

naren approved this look and behaviour on 2026-12-26. **It is the reference for #204: build it exactly this way.**
It is a reference only. The app does not load it.

- `phone-ground-day.png`, `phone-ground-night.png`: the view from the ground
- `phone-space.png`, `desktop-space.png`: the view from space, dark mode
- `phone-light-mode.png`: light mode

## Credits

- Stars and star lines: d3-celestial, BSD licence. See `LICENSE-d3-celestial`.
- Coastlines: Natural Earth (public domain), through world-atlas.
- Sanskrit text: Sanskrit Wikisource, CC BY-SA 4.0.
- Name meanings: `ui/src/data/nameExplanations.ts`. No meaning is checked by a Sanskrit reader yet.
