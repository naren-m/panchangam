# Calculation methods: Drik and Vakya

Panchangam makers follow one of two methods. They can give different times for the same tithi, nakshatra,
yoga or karana. Near sunrise, that can change which one names the day, and so the date of a festival.

| | Drik Ganita | Vakya |
|---|---|---|
| Sun and Moon positions | Computed with modern astronomy, to agree with observation | Read from traditional tables of memorised sentences (vakyas) |
| Typical use | Most printed and online panchangams today | Some traditional panchangams and temples, notably in Tamil Nadu |
| In this app | The only method | Not available, and not planned ([#251](https://github.com/naren-m/panchangam/issues/251)) |

Choose Drik to match the observed sky. If your family or temple follows a Vakya panchangam, check important
dates against that panchangam: this app does not compute them.

## In the API

`calculation_method` in gRPC, `method` on `/api/v1/panchangam`, and `method` or `calculation_method` on
`/api/v1/tithi/current`:

- empty or `Drik` (any letter case) gives Drik results;
- any other value, including `Vakya` and the old default `traditional`, is rejected. HTTP returns
  400 `INVALID_PARAMETERS`; gRPC returns `InvalidArgument`.

## Why Vakya is not implemented

A Vakya result needs a named, published set of tables and known dates to test against. The repository has
neither. The Vakya code under `api/implementations/` uses approximate mean motions, not those tables, and the
app does not import it. Surya Siddhanta is a different system and is not a substitute.
