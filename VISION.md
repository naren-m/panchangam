# Panchangam: Vision

Status: draft, 2026-12-26. Items marked **(proposed)** are not decided yet.

## In one line

Pick a day, see its panchangam, see the sky that produced it, and find out why everything has the name it has.

## Who it is for

Naren, family and friends, and above all their kids. People who are curious, not people who already know how to
read an almanac.

It should feel like a fun science project, not something only grandparents consult. A printed panchangam gives you
the answer. This one shows you where the answer comes from.

**The test for every feature:** does it make a kid ask the next question?

## What you can do with it

### 1. See the whole day

One page for one day and place:

- The five limbs: tithi, vara, nakshatra, yoga and karana.
- When each one changes. A day can hold two tithis or two nakshatras, so show both, with the time of the switch.
- Sunrise, sunset, moonrise and moonset.
- Muhurtas, and the periods people check: Rahu Kalam, Yamagandam, Gulika Kalam and Abhijit.

### 2. See the month, with the days that matter

A clean calendar on the Gregorian grid:

- Festivals and important days, placed by the lunar calendar.
- **Indian birthdays.** Enter a birth date, time and place. The app finds the Indian birthday and shows which
  Gregorian date it falls on this year, and in later years.

### 3. See the planets, two ways

Both views show the same moment, and one time control moves both:

- **The real sky.** Where the Sun, Moon and planets are, against the stars and the 27 nakshatras.
- **The Jyotisha box chart.** The same positions in the traditional 12-box layout.

Seeing them side by side is the point. The box chart stops being mysterious once you watch the Moon cross a
boundary in the sky and change box at the same moment.

### 4. Ask "why is it called that?"

Every name can be opened. Each explanation answers three things:

1. **What does the word mean?** Chaturthi means "fourth".
2. **What is happening in the sky?** Each tithi is 12° of the Moon pulling ahead of the Sun.
3. **Why this one, right now?** The Moon is between 36° and 48° past the full moon, so it is the fourth tithi of
   the waning half.

Nakshatras also get their stars, symbol, deity and story. Months get theirs too: Chaitra is named after Chitra,
the nakshatra near the full moon of that month.

### 5. Drag time and watch it happen

A time slider runs through the day. As you drag, the sky turns, the planets move, and the tithi and nakshatra change
in front of you.

### 6. Open the book behind it all

The Surya Siddhanta itself is part of the app. Read a verse, see its words split apart, and see what it computes:

- **Its number code.** The book writes numbers as words. "Tastes, fires, three, three, arrows, seven, mountains,
  arrows" is 57,753,336, the Moon's trips around the Earth in 4,320,000 years.
- **How good it was.** That number gives a month of 27.32167 days. Today's value is 27.32166. They differ by about
  one second.
- **What it knew.** Verse 12.53 says the Earth is a ball in space, and asks where its "up" could be.
- **Its Moon against the real Moon.** Run the book's own method and compare it with the sky.

We use the Sanskrit Analyzer project to split the verses into words.

## The prototype

Open `prototype/index.html` in a browser. It needs no server. It is throwaway code that shows the whole idea on one
page, so we can agree on the idea before we build it into the app.

| Part | In the prototype |
|---|---|
| Day, time slider, "Play the day" | Working, with exact change times for tithi, nakshatra, yoga and karana |
| Real sky | Sun, Moon, five planets, nakshatra stars, and the 27 nakshatras along the Moon's road |
| Box chart | South and North Indian, with Rahu, Ketu and the rising sign |
| "Why is it called that?" | All 27 nakshatras, all tithis, yogas and weekdays. Origins of most karana names are open. |
| Month calendar | Moon phase, tithi and 15 festivals |
| Indian birthday | By tithi, for the next five years |
| Surya Siddhanta | Number code, Moon comparison and three verses |

What we checked:

- Sun, Moon and planet positions agree with a second astronomy library (PyEphem) to within 11 arcseconds, on 5 dates.
- Tithi change times are within 2 minutes of the current app, for one day.
- All 15 festivals appear once a year from 2024 to 2027. Dates still need a check against a published panchangam.

What still needs a person who knows Sanskrit or Jyotisha:

- The English translations and name meanings.
- Which star belongs to each nakshatra. Traditions differ.
- The Surya Siddhanta Moon. It is our own rebuild of the method, and it leaves out some small corrections.
- The word splitting is good, but the analyser's grammar labels are sometimes wrong. Do not show them unchecked.

## The day page, as a sketch

```text
 Sat 26 Dec 2026                          Milpitas, CA
 ┌──────────────────────────────────────────────────┐
 │ Tithi       Krishna Chaturthi → next at hh:mm     │  each name opens
 │ Nakshatra   Ashlesha          → next at hh:mm     │  "why is it called
 │ Yoga · Karana · Vara                              │   that?"
 ├────────────────────────┬─────────────────────────┤
 │      Real sky          │   Jyotisha box chart    │
 │   Moon in Ashlesha     │   ┌──┬──┬──┬──┐         │
 │        ☾ · ·           │   ├──┼──┴──┼──┤         │
 │   ─────────────────    │   ├──┤     ├──┤         │
 │        horizon         │   └──┴──┴──┴──┘         │
 ├────────────────────────┴─────────────────────────┤
 │ sunrise ━━━━━━━━━●━━━━━━━━━ sunset ━━━ sunrise    │  drag to move time
 │        Rahu Kalam   Abhijit                       │
 └──────────────────────────────────────────────────┘
```

## Principles

- **Curiosity first.** Playful and scientific. Every screen has something to touch.
- **Simple page first.** The day view fits in one look. Depth is one tap away, never in the way.
- **Show the cause.** Any value on the page can be traced to an angle in the sky.
- **One source of positions (proposed).** The calendar, sky and box chart use the same calculated positions, so
  they can never disagree.
- **Honest numbers (proposed).** Name the calculation method. Where traditions differ, say so.
- **Meaning is sourced (proposed).** Separate word meaning, astronomy and traditional story. Cite the source, and
  say when the origin of a name is uncertain.

## What it is not (proposed)

- Not a horoscope or prediction app. The box chart shows where the planets are, not what they mean for you.
- Not a planetarium. The sky view explains the panchangam and stops there.
- Not a commercial product. No accounts, ads or growth goals.

## Where we are today

Checked on 2026-12-26 against `origin/main` (`6fca01b`) and the deployed app.

| Part of the vision | Today | Gap |
|---|---|---|
| Five limbs for a day | Works | The API gives no change times for nakshatra, yoga and karana. It sends `00:00:00`. |
| Exact change times | Tithi searches for its real boundary | Nakshatra uses an average length of 27.32 hours, so its times are only estimates. |
| Muhurtas | Rahu Kalam, Yamagandam, Gulika and Abhijit work | The full list is not in the day API. The code divides daylight by 30, while the usual rule is 15 by day and 15 by night. Needs checking. |
| Month calendar | Works | None for the basic view |
| Time slider | Not built | All of it |
| Important days | Ekadashi, Purnima, Amavasya, Diwali and a few more | Many major festivals are missing. |
| Indian birthdays | Not built | All of it. The lunar month calculation it needs now exists. |
| Real sky view | A 3D sky exists | It draws the Sun and Moon from rough formulas plus two stars. It has no planets. |
| Planet positions | A `sky-view` API exists | The deployed one returns `EPHEMERIS_UNAVAILABLE`. |
| Jyotisha box chart | Not built | All of it, including Rahu, Ketu and the lagna (rising sign) |
| "Why is it called that?" | Deity and symbol data exist for nakshatras | No name origins. |
| Surya Siddhanta | Mentioned in code comments only. The full Sanskrit text is now in `texts/surya-siddhanta/`. | Positions use modern formulas with the Lahiri correction. |
| Public site | Runs at home, set up for `panchangam.naren.me` | That name has no public DNS record, so nobody outside can open it. |

## Order of work (proposed)

1. **Make the day trustworthy.** Exact change times for all five limbs, plus the full muhurta list.
2. **Put it online.** Friends can open it, and their questions steer the rest.
3. **Why is it called that?** Start with tithis and nakshatras. This is what makes the app different.
4. **Indian birthdays.** The feature family will come back for.
5. **Two views of the planets, with the time slider.** Fix the positions API, then the box chart, then the real sky
   on the same data.
6. **The Surya Siddhanta reader.** Start with the ten or so verses that explain what is on the day page.

## How we know it works (proposed)

- A kid drags the slider without being told to, and asks a question.
- A friend who has never read a panchangam can explain what a tithi is after five minutes with the app.
- Family members use it to look up their own Indian birthdays.
- Change times match a trusted published panchangam to within a few minutes.

## Open decisions

### 1. What does "as the Surya Siddhanta says" mean for the numbers?

The Surya Siddhanta's own formulas give slightly different positions from the real sky. In our rebuild, over 2026 and
2027, tithi timing differs by about 2 hours on average and 6 hours at most.

| | What | What follows |
|---|---|---|
| A | Modern positions, with Surya Siddhanta concepts and explanations | The panchangam always matches the sky view. The app works this way now. |
| B | Surya Siddhanta formulas everywhere | Faithful to the text, but the numbers and the real sky disagree. |
| C | A by default, plus a "what would the Surya Siddhanta say?" comparison | Most fun, but a second calculation engine to build and check. |

Recommendation: C. The prototype shows this, with A for the calendar and the book's Moon as a comparison.

### 2. Which Indian birthday?

- By tithi: same lunar month, half and tithi as at birth.
- By nakshatra: same birth star in the same solar month.

Families differ. Recommendation: tithi first, nakshatra as an option.

### 3. Which box chart?

- South Indian: each sign keeps its box, and the planets move.
- North Indian: each house keeps its place, and the signs move.

Recommendation: South Indian first. Fixed boxes make motion easy to follow. The prototype has both, so try them.

### 4. Where do birthdays live?

Birth date, time and place are private, and the site will be public. Recommendation: keep them in the browser on
each person's own device, and send nothing to the server to store.
