package astronomy

import (
	"context"
	"fmt"
	"math"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
)

// LimbKind names one of the four panchangam limbs that change during a day.
type LimbKind string

const (
	LimbTithi     LimbKind = "TITHI"
	LimbNakshatra LimbKind = "NAKSHATRA"
	LimbYoga      LimbKind = "YOGA"
	LimbKarana    LimbKind = "KARANA"
)

// LimbInterval is one stretch of time during which a limb keeps one value.
// Number is the tithi (1-30), nakshatra (1-27), yoga (1-27) or half-tithi (1-60).
type LimbInterval struct {
	Kind   LimbKind
	Number int
	Name   string
	Start  time.Time
	End    time.Time
}

// limbSpec describes a limb as an angle that grows with time and is cut into
// equal steps. One boundary search serves all four limbs.
type limbSpec struct {
	kind  LimbKind
	step  float64 // degrees per value
	angle func(sunLong, moonLong float64, t time.Time) float64
}

func (s limbSpec) count() int { return int(math.Round(360 / s.step)) }

var (
	tithiSpec = limbSpec{LimbTithi, 12, func(sun, moon float64, _ time.Time) float64 {
		return normalizeLongitude(moon - sun)
	}}
	karanaSpec = limbSpec{LimbKarana, 6, func(sun, moon float64, _ time.Time) float64 {
		return normalizeLongitude(moon - sun)
	}}
	nakshatraSpec = limbSpec{LimbNakshatra, 360.0 / 27.0, func(_, moon float64, t time.Time) float64 {
		return SiderealLongitude(moon, t)
	}}
	yogaSpec = limbSpec{LimbYoga, 360.0 / 27.0, func(sun, moon float64, t time.Time) float64 {
		return normalizeLongitude(SiderealLongitude(sun, t) + SiderealLongitude(moon, t))
	}}
)

const (
	// crossingTolerance is the angle error, in degrees, at which a boundary
	// counts as found. The Moon moves about 0.5 degrees an hour, so this is
	// about two seconds. The ephemeris steps in about one second, so a tighter
	// tolerance can bounce between two samples and never settle.
	crossingTolerance = 3e-4
	crossingMaxIter   = 40
	crossingProbe     = time.Hour
)

// terrestrialTimeOffset is TT minus UT, about 69 seconds in the 2020s. The
// ephemeris providers treat the Julian day they are given as terrestrial time,
// but callers pass UT, so boundaries would come about a minute late without it.
const terrestrialTimeOffset = 69 * time.Second

func (s limbSpec) angleAt(ctx context.Context, m *ephemeris.Manager, t time.Time) (float64, error) {
	positions, err := m.GetPlanetaryPositions(ctx, ephemeris.TimeToJulianDay(t.Add(terrestrialTimeOffset)))
	if err != nil {
		return 0, fmt.Errorf("failed to get planetary positions: %w", err)
	}
	return s.angle(positions.Sun.Longitude, positions.Moon.Longitude, t), nil
}

// signedDelta is the angle from target to a, folded into [-180, 180).
func signedDelta(a, target float64) float64 {
	d := math.Mod(a-target, 360)
	if d >= 180 {
		d -= 360
	} else if d < -180 {
		d += 360
	}
	return d
}

// crossing finds the time near `from` at which the limb angle equals target.
// It uses the secant method, which converges in a few steps because the angle
// is nearly linear in time over a day.
func (s limbSpec) crossing(ctx context.Context, m *ephemeris.Manager, from time.Time, target float64, forward bool) (time.Time, error) {
	probe := crossingProbe
	if !forward {
		probe = -probe
	}

	a0, err := s.angleAt(ctx, m, from)
	if err != nil {
		return time.Time{}, err
	}
	t0, d0 := from, signedDelta(a0, target)
	if math.Abs(d0) < crossingTolerance {
		return t0, nil
	}

	t1 := from.Add(probe)
	a1, err := s.angleAt(ctx, m, t1)
	if err != nil {
		return time.Time{}, err
	}
	d1 := signedDelta(a1, target)

	// The rate comes from the one-hour probe and stays fixed. Re-estimating it
	// from points a few seconds apart would only amplify ephemeris noise.
	rate := (d1 - d0) / t1.Sub(t0).Hours() // degrees per hour
	if rate <= 0 {
		return time.Time{}, fmt.Errorf("%s angle is not increasing near %s", s.kind, from.Format(time.RFC3339))
	}
	for i := 0; i < crossingMaxIter; i++ {
		if math.Abs(d1) < crossingTolerance {
			return t1, nil
		}
		t1 = t1.Add(time.Duration(-d1 / rate * float64(time.Hour)))
		a1, err = s.angleAt(ctx, m, t1)
		if err != nil {
			return time.Time{}, err
		}
		d1 = signedDelta(a1, target)
	}
	return time.Time{}, fmt.Errorf("%s boundary near %s did not converge", s.kind, from.Format(time.RFC3339))
}

// indexAt returns the zero-based value index in force at t.
func (s limbSpec) indexAt(ctx context.Context, m *ephemeris.Manager, t time.Time) (int, error) {
	a, err := s.angleAt(ctx, m, t)
	if err != nil {
		return 0, err
	}
	idx := int(math.Floor(a / s.step))
	return idx % s.count(), nil
}

// bounds returns the start and end of value idx, which must be the value in
// force at ref.
func (s limbSpec) bounds(ctx context.Context, m *ephemeris.Manager, ref time.Time, idx int) (start, end time.Time, err error) {
	start, err = s.crossing(ctx, m, ref, float64(idx)*s.step, false)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	end, err = s.crossing(ctx, m, ref, float64(idx+1)*s.step, true)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	return start, end, nil
}

// intervals lists every value of the limb that overlaps [from, to), in order.
func (s limbSpec) intervals(ctx context.Context, m *ephemeris.Manager, from, to time.Time) ([]LimbInterval, error) {
	idx, err := s.indexAt(ctx, m, from)
	if err != nil {
		return nil, err
	}
	start, end, err := s.bounds(ctx, m, from, idx)
	if err != nil {
		return nil, err
	}

	var out []LimbInterval
	for {
		out = append(out, LimbInterval{Kind: s.kind, Number: idx + 1, Name: limbName(s.kind, idx+1), Start: start, End: end})
		if !end.Before(to) {
			return out, nil
		}
		idx = (idx + 1) % s.count()
		start = end
		end, err = s.crossing(ctx, m, start, float64(idx+1)*s.step, true)
		if err != nil {
			return nil, err
		}
		if len(out) > 8 {
			return nil, fmt.Errorf("too many %s intervals between %s and %s", s.kind, from.Format(time.RFC3339), to.Format(time.RFC3339))
		}
	}
}

func limbName(kind LimbKind, number int) string {
	switch kind {
	case LimbTithi:
		return TraditionalTithiNames[number]
	case LimbNakshatra:
		return NakshatraData[number].Name
	case LimbYoga:
		return YogaData[number].Name
	case LimbKarana:
		tithi := (number-1)/2 + 1
		half := (number-1)%2 + 1
		return KaranaData[(&KaranaCalculator{}).calculateKaranaNumber(tithi, half)].Name
	}
	return ""
}

// CalculateTithiIntervals returns every tithi interval that overlaps [from, to), in order.
func CalculateTithiIntervals(ctx context.Context, m *ephemeris.Manager, from, to time.Time) ([]LimbInterval, error) {
	return tithiSpec.intervals(ctx, m, from, to)
}

// CalculateLimbIntervals returns every tithi, nakshatra, yoga and karana
// interval that overlaps [from, to), grouped by kind in that order and sorted
// by start time within each kind.
func CalculateLimbIntervals(ctx context.Context, m *ephemeris.Manager, from, to time.Time) ([]LimbInterval, error) {
	var all []LimbInterval
	for _, spec := range []limbSpec{tithiSpec, nakshatraSpec, yogaSpec, karanaSpec} {
		part, err := spec.intervals(ctx, m, from, to)
		if err != nil {
			return nil, fmt.Errorf("failed to calculate %s intervals: %w", spec.kind, err)
		}
		all = append(all, part...)
	}
	return all, nil
}
