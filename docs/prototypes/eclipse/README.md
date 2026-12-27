# Eclipse prototype

Open `index.html` in a browser and tap "Next eclipse". It needs a connection for three.js r128, astronomy-engine 2.1.19 and the fonts.
It is the sky window prototype (`../204-sky-window/`) with eclipses added. It is a reference only: the app does not load it.

## Reference screenshots

`reference/` holds Chromium screenshots at device scale 1, with the clock at 2026-12-26 20:00 UTC, home Milpitas, dark mode unless the name says light, and motion reduced.

- `*-whole`: the whole picture, with Rahu and Ketu. `*-close`: the close-up. `*-ground`: from the place the button names.
- `panel-*`: the full page for the eclipse of 2027-08-02.
- Taken without Google Fonts, so the letters are fallbacks. Compare layout, picture and wording, not letter shapes.

## The app's set

`app/` holds the app's own screenshots (#237), with the same clock, place, mode and motion, to compare with `*-whole`
and `*-close` here. The API's answers came from the gateway. Taken on macOS without Google Fonts, so the fallback
letters differ. Still to come from other issues under #235: the "Stand in" button and the panel's eclipse text.

## Credits

Same as `../204-sky-window/README.md`. No Sanskrit meaning here is checked by a Sanskrit reader yet.
