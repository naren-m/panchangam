package astronomy

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"go.opentelemetry.io/otel/trace"
)

// Rule codes name how a birthday date was chosen. They are stable API values.
const (
	// BirthdayRuleTithiAtSunrise: the tithi is present at exactly one sunrise.
	BirthdayRuleTithiAtSunrise = "tithi_at_sunrise"
	// BirthdayRuleTithiAtTwoSunrisesFirst: the tithi is at two sunrises; the first day is used.
	BirthdayRuleTithiAtTwoSunrisesFirst = "tithi_at_two_sunrises_first_day"
	// BirthdayRuleTithiSkippedDayOfTithi: the tithi is at no sunrise; the day in which it starts and ends is used.
	BirthdayRuleTithiSkippedDayOfTithi = "tithi_skipped_day_of_tithi"

	// BirthdayMonthRuleNija: the nija (normal) month of the birth month name.
	BirthdayMonthRuleNija = "nija_month"
	// BirthdayMonthRuleNijaAdhikaPresent: the target year has an adhika month of that name; the nija month is used.
	BirthdayMonthRuleNijaAdhikaPresent = "nija_month_year_has_adhika"
	// BirthdayMonthRuleNijaOfAdhikaBirth: the person was born in an adhika month; the nija month of the same name is used.
	BirthdayMonthRuleNijaOfAdhikaBirth = "nija_month_of_adhika_birth"
)

// Warning codes returned with a result.
const (
	BirthdayWarningTimeUnknown = "birth_time_unknown_result_can_be_one_day_off"
)

// MaxBirthdayYears is the most years one request may ask for.
const MaxBirthdayYears = 20

// BirthdayRequest holds the inputs for FindIndianBirthdays.
type BirthdayRequest struct {
	// BirthDate carries the civil date of birth in BirthTZ; only its date parts are used.
	BirthDate time.Time
	// BirthClock is the time of day in BirthTZ. Ignored when TimeKnown is false.
	BirthClock time.Duration
	TimeKnown  bool
	BirthTZ    *time.Location
	BirthPlace Location

	Residence   Location
	ResidenceTZ *time.Location

	// From is the first date to report; results are the next Years birthdays on or after it.
	From  time.Time
	Years int
}

// BirthdayBirth describes the birth moment.
type BirthdayBirth struct {
	TithiNumber    int
	TithiName      string
	Paksha         string
	PakshaDay      int
	LunarMonth     string
	IsAdhikaMonth  bool
	NakshatraNo    int
	NakshatraName  string
	NakshatraPada  int
	UsedSunriseFor bool // true when the birth time was unknown and sunrise was used
}

// BirthdayDate is one birthday on the Gregorian calendar.
type BirthdayDate struct {
	Date      string // YYYY-MM-DD at the residence
	Rule      string
	MonthRule string
}

// BirthdayResult is the output of FindIndianBirthdays.
type BirthdayResult struct {
	Birth    BirthdayBirth
	Dates    []BirthdayDate
	Warnings []string
}

// BirthdayCalculator finds Indian birthdays.
type BirthdayCalculator struct {
	manager    *ephemeris.Manager
	months     *LunarMonthCalculator
	nakshatras *NakshatraCalculator
}

// NewBirthdayCalculator creates a BirthdayCalculator.
func NewBirthdayCalculator(manager *ephemeris.Manager) *BirthdayCalculator {
	return &BirthdayCalculator{
		manager:    manager,
		months:     NewLunarMonthCalculator(manager),
		nakshatras: NewNakshatraCalculator(manager),
	}
}

// unrecordedContext returns a context whose parent span is valid but not sampled, so spans that
// the shared calculators start below it are not recorded. Birth data must not reach traces.
func unrecordedContext(ctx context.Context) context.Context {
	sc := trace.NewSpanContext(trace.SpanContextConfig{
		TraceID:    trace.TraceID{1},
		SpanID:     trace.SpanID{1},
		TraceFlags: 0,
		Remote:     true,
	})
	return trace.ContextWithSpanContext(ctx, sc)
}

// birthInstant builds the wall-clock time in tz. Adding the clock to local midnight
// would be an hour off on a DST-change day.
func birthInstant(date time.Time, clock time.Duration, tz *time.Location) time.Time {
	y, m, d := date.Date()
	h := int(clock / time.Hour)
	min := int(clock % time.Hour / time.Minute)
	return time.Date(y, m, d, h, min, 0, 0, tz)
}

// FindIndianBirthdays returns the birth panchanga details and the next req.Years birthdays.
// Errors never include request values.
func (b *BirthdayCalculator) FindIndianBirthdays(ctx context.Context, req BirthdayRequest) (*BirthdayResult, error) {
	if req.Years < 1 || req.Years > MaxBirthdayYears {
		return nil, errors.New("years out of range")
	}
	if req.BirthTZ == nil || req.ResidenceTZ == nil {
		return nil, errors.New("time zone missing")
	}

	ctx = unrecordedContext(ctx)
	res := &BirthdayResult{}
	y, m, d := req.BirthDate.Date()
	birth := birthInstant(req.BirthDate, req.BirthClock, req.BirthTZ)
	if !req.TimeKnown {
		sunrise, err := sunriseAt(ctx, req.BirthPlace, req.BirthTZ, y, m, d)
		if err != nil {
			return nil, errors.New("sunrise calculation failed")
		}
		birth = sunrise
		res.Birth.UsedSunriseFor = true
		res.Warnings = append(res.Warnings, BirthdayWarningTimeUnknown)
	}

	tithi, err := b.tithiNumberAt(ctx, birth)
	if err != nil {
		return nil, errors.New("tithi calculation failed")
	}
	month, err := b.months.LunarMonthAt(ctx, birth)
	if err != nil {
		return nil, errors.New("lunar month calculation failed")
	}
	nak, err := b.nakshatras.GetNakshatraForTime(ctx, birth)
	if err != nil {
		return nil, errors.New("nakshatra calculation failed")
	}

	paksha, pakshaDay := "Shukla", tithi
	if tithi > 15 {
		paksha, pakshaDay = "Krishna", tithi-15
	}
	res.Birth.TithiNumber = tithi
	res.Birth.TithiName = TithiNames[tithi]
	res.Birth.Paksha = paksha
	res.Birth.PakshaDay = pakshaDay
	res.Birth.LunarMonth = month.Name
	res.Birth.IsAdhikaMonth = month.IsAdhika
	res.Birth.NakshatraNo = nak.Number
	res.Birth.NakshatraName = nak.Name
	res.Birth.NakshatraPada = nak.Pada

	from := time.Date(req.From.Year(), req.From.Month(), req.From.Day(), 0, 0, 0, 0, req.ResidenceTZ)
	// Rough place of the birthday in the Gregorian year: the birth day of year.
	// Start a year early: the previous year's birthday can fall in early January of from's year.
	for year := from.Year() - 1; len(res.Dates) < req.Years && year < from.Year()+req.Years+2; year++ {
		estimate := time.Date(year, m, d, 12, 0, 0, 0, req.ResidenceTZ)
		date, err := b.birthdayInYear(ctx, estimate, tithi, month, req)
		if err != nil {
			return nil, errors.New("birthday calculation failed")
		}
		if date == nil {
			continue
		}
		day, _ := time.ParseInLocation("2006-01-02", date.Date, req.ResidenceTZ)
		if day.Before(from) {
			continue
		}
		res.Dates = append(res.Dates, *date)
	}
	return res, nil
}

// birthdayInYear finds the birthday near estimate in the nija month with the birth month name.
func (b *BirthdayCalculator) birthdayInYear(ctx context.Context, estimate time.Time, tithi int, birthMonth *LunarMonth, req BirthdayRequest) (*BirthdayDate, error) {
	cursor := estimate.AddDate(0, 0, -50)
	var target *LunarMonth
	for i := 0; i < 7; i++ {
		lm, err := b.months.LunarMonthAt(ctx, cursor)
		if err != nil {
			return nil, err
		}
		if lm.Name == birthMonth.Name && !lm.IsAdhika {
			target = lm
			break
		}
		cursor = lm.NextNewMoon.Add(2 * time.Hour)
	}
	if target == nil {
		return nil, nil
	}

	monthRule := BirthdayMonthRuleNija
	if birthMonth.IsAdhika {
		monthRule = BirthdayMonthRuleNijaOfAdhikaBirth
	} else {
		prev, err := b.months.LunarMonthAt(ctx, target.NewMoon.Add(-48*time.Hour))
		if err != nil {
			return nil, err
		}
		if prev.IsAdhika && prev.Name == target.Name {
			monthRule = BirthdayMonthRuleNijaAdhikaPresent
		}
	}

	// Sunrise days whose sunrise lies in the month and carries the tithi.
	// The tithi sits about (tithi-1) * 0.98 days after the new moon; scan a window around that.
	center := int(float64(tithi-1) * meanSynodicMonthDays / 30)
	first := target.NewMoon.In(req.ResidenceTZ)
	var hits []time.Time
	for off := center - 3; off <= center+4; off++ {
		day := first.AddDate(0, 0, off)
		sunrise, err := sunriseAt(ctx, req.Residence, req.ResidenceTZ, day.Year(), day.Month(), day.Day())
		if err != nil {
			return nil, err
		}
		if sunrise.Before(target.NewMoon) || !sunrise.Before(target.NextNewMoon) {
			continue
		}
		n, err := b.tithiNumberAt(ctx, sunrise)
		if err != nil {
			return nil, err
		}
		if n == tithi {
			hits = append(hits, sunrise)
		}
	}

	out := &BirthdayDate{MonthRule: monthRule}
	switch {
	case len(hits) == 1:
		out.Rule = BirthdayRuleTithiAtSunrise
		out.Date = hits[0].In(req.ResidenceTZ).Format("2006-01-02")
	case len(hits) > 1:
		out.Rule = BirthdayRuleTithiAtTwoSunrisesFirst
		out.Date = hits[0].In(req.ResidenceTZ).Format("2006-01-02")
	default:
		// Skipped tithi: find an instant inside it and use the sunrise day that holds it.
		var inside time.Time
		start := target.NewMoon.Add(time.Duration(float64(center-3) * 24 * float64(time.Hour)))
		for t := start; t.Before(target.NextNewMoon); t = t.Add(30 * time.Minute) {
			n, err := b.tithiNumberAt(ctx, t)
			if err != nil {
				return nil, err
			}
			if n == tithi {
				inside = t
				break
			}
		}
		if inside.IsZero() {
			return nil, fmt.Errorf("tithi not found in month")
		}
		local := inside.In(req.ResidenceTZ)
		sunrise, err := sunriseAt(ctx, req.Residence, req.ResidenceTZ, local.Year(), local.Month(), local.Day())
		if err != nil {
			return nil, err
		}
		if sunrise.After(inside) {
			local = local.AddDate(0, 0, -1)
		}
		out.Rule = BirthdayRuleTithiSkippedDayOfTithi
		out.Date = local.Format("2006-01-02")
	}
	return out, nil
}

// sunriseAt returns the sunrise of a civil date at loc as an absolute instant.
// The sunrise calculator gives a clock time on the UTC date, so shift it by whole days
// until it falls in the 14 hours before local noon.
func sunriseAt(ctx context.Context, loc Location, tz *time.Location, year int, month time.Month, day int) (time.Time, error) {
	st, err := CalculateSunTimesWithContext(ctx, loc, time.Date(year, month, day, 12, 0, 0, 0, tz))
	if err != nil {
		return time.Time{}, err
	}
	noon := time.Date(year, month, day, 12, 0, 0, 0, tz)
	s := st.Sunrise
	for s.After(noon) {
		s = s.Add(-24 * time.Hour)
	}
	for noon.Sub(s) > 14*time.Hour {
		s = s.Add(24 * time.Hour)
	}
	return s, nil
}

// tithiNumberAt returns the tithi (1-30) at an exact instant.
func (b *BirthdayCalculator) tithiNumberAt(ctx context.Context, t time.Time) (int, error) {
	positions, err := b.manager.GetPlanetaryPositions(ctx, ephemeris.TimeToJulianDay(t))
	if err != nil {
		return 0, fmt.Errorf("failed to get planetary positions: %w", err)
	}
	return tithiNumberFromLongitudes(positions.Sun.Longitude, positions.Moon.Longitude), nil
}
