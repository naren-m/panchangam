# Vision: naren-m/panchangam

Status: DRAFT by Claude from naren's `VISION.md`, chat and the open issues, 2026-12-26. naren must confirm it. Rules marked (proposed) are not yet naren's decision, and they settle no question until naren removes the mark.
The lane decider reads this file. It answers a lane question only when this file settles the question.

## Purpose

Pick a day, see its panchangam, see the sky that produced it, and find out why everything has the name it has. It is for naren, family and friends, and above all their kids. It is a fun, curious science project. The site is public at panchangam.naren.me, open to anyone with no login (naren, 2026-12-26).

## Principles

1. Curiosity first. When two options are equal in other ways, pick the one that makes a kid ask the next question. This rule never settles scope or a new feature.
2. Simple page first. The day view fits in one look. Depth is one tap away. Every page works at 375 px with no sideways scroll.
3. Show the cause. A value on the page can be traced to an angle in the sky.
4. One source of positions (proposed). The calendar, sky and box chart use the same calculated positions. The UI does not calculate its own.
5. Modern positions with the Lahiri correction are the default (proposed). The Surya Siddhanta's own numbers appear only as a labelled comparison.
6. Honest numbers (proposed). A wrong value is worse than no value. When a value cannot be calculated, say why. Test a calculation against a reference that is independent of the code.
7. Sourced meaning (proposed). Keep word meaning, astronomy and traditional story apart. Name the source. Text that is not checked by a Sanskrit reader says so on the page. That note does not replace a source that the issue requires. Text written from memory does not merge as fact. Never write a source that nobody opened. Credit Sanskrit Wikisource (CC BY-SA) wherever its Surya Siddhanta text is shown.
8. Not a horoscope (proposed). State a custom as a custom. Do not predict, and do not tell the reader to do or avoid something.
9. Words for a ten-year-old. Explain each Sanskrit term where it appears.
10. Birth details are private (proposed). Names and saved people stay on the device. Birth date, time and place go to the server only in a request body, only to calculate. They are never in a URL, log, trace, cache or database, and never go to another service.
11. The repo is public. No home network details and no details of real people in code, tests, issues or PRs. Use made-up people in tests.
12. Tests. Go tests and UI tests pass before a merge. Coverage stays at 90% or more (CLAUDE.md). Add rows to an existing table where one fits.

## Choices already made (proposed)

- Indian birthdays go by tithi. The nakshatra birthday comes later.
- The South Indian box chart is the default. The North Indian chart is an option.
- Where traditions differ, use the choice that the issue names, and say on the page that traditions differ.
- A smaller version may merge when all of these are true. If one is not true, escalate.
  - What it shows is correct.
  - The use that the issue's "Why" section gives works.
  - The gap is not about privacy, sources or correct values.
  - The page does not look complete where something is missing. It says what is missing.
  - The PR lists the gap as a follow-up.

## Always escalate to naren

- A new feature, or the removal of a feature, that the issue does not ask for.
- Accounts, ads, analytics, payments, or a new outside service that receives data from visitors.
- Any change to where birth details go, or to how long they are kept.
- A first choice or a change of the calculation method, the ayanamsa, the lunar node or the festival rules, unless the issue names it.
- A change to who can open the site, or to the rate limit.
- A change to a public API route or response shape that the issue does not ask for.
- Taking the "not checked" note off a text. Only a person who knows Sanskrit can clear it.
- Deleting or rewriting the source texts in `texts/`.
- Security, secrets, CI, deploy, or infrastructure.
- Any question where the recommended option conflicts with a principle above, unless another offered option is clearly within the principles.
- Any question that depends on an item under Unknown.

## Unknown

- Who checks the Sanskrit names, meanings and translations?
- Which published panchangam is the reference for festival dates?
