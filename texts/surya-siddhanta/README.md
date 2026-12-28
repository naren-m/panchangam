# Surya Siddhanta, Sanskrit text

All 14 chapters, saved unchanged (wikitext) from Sanskrit Wikisource on 2026-12-26.

- Source: https://sa.wikisource.org/wiki/सूर्यसिद्धान्तः
- Exact page revisions: `source.json`
- Licence: the Sanskrit text is ancient and out of copyright. Wikisource pages are shared under
  Creative Commons Attribution-ShareAlike, so credit Wikisource when you publish from these files.

## Before you quote from it

- This is one e-text, not a critical edition. It has typing errors. Example: 12.53 has `क्वोर्धवं` for `क्वोर्ध्वं`.
- Variant readings appear inline as `(C ...)` with `*` marks. Numbers in brackets are an editor's notes.
- `+अ` marks an avagraha (`ऽ`).
- Check quoted verses against a printed edition before the public site uses them.

## Draft word splits

`analysis.json` has draft word splits for all 500 verses, made by a program outside this repo. Nobody has checked them:
some are wrong, and at least 19 verses have words missing. Do not correct the file by hand.

- `npm run build:terms` in `ui/` makes the lists behind "Verses that speak of" (`ui/src/data/verseTerms.json`).
- `npm run report:verses` in `ui/` prints the numbers spelled in words, and where these splits differ from ours.
- The app never loads `analysis.json`. A test fails when a verse no longer matches the text it was made from.
