# The first page as built (#211)

Each image shows the prototype on the left and the built app on the right: Chromium at device scale 1, Milpitas,
taken without network access to Google Fonts. The built app ran on real API answers.

- `panel-*` and `panel-end-*` (the bottom of the panel): both sides taken on the same machine, 2026-12-26 19:50 UTC,
  by the method of `../built-210/`. The prototype could not load three.js or astronomy-engine, so its picture is
  missing. A stand-in gave it the Sun and Moon from the API, moved in a straight line, so its two end times are
  later than the built ones; `../reference/panel-*.png` show the prototype's own times, which match.
- `ground-*` and `space-*`: the left side is the picture in `../reference/`, taken with the real libraries on
  another machine, so its letters are lighter than on the right.

What differs: the place list is the app's own, with "Use my location" beside it, so the Light/Dark button moves to a second line; a
link to the other pages; and the word "Prototype." is gone from the last note.
