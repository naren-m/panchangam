// Package suryasiddhanta rebuilds the Surya Siddhanta's method for the Sun and
// the Moon, only so the book can be compared with the real sky. The calendar
// uses modern positions: no tithi, nakshatra, calendar or festival code may
// import this package (guard_test.go checks that).
//
// The method leaves out some small corrections, and the apsis start values
// (Moon 90°, Sun 77.28°) come from tradition, not from a verse we quote.
package suryasiddhanta

import (
	"math"
	"time"
)

const (
	// epochJD is the Julian day of the Kali epoch at midnight.
	epochJD = 588465.5
	// ujjainLongitude is degrees east; the book counts days from midnight there.
	ujjainLongitude = 75.7683
	// civilDays and the turns below are counts over one mahayuga (1.29-1.33).
	civilDays     = 1577917828.0
	sunTurns      = 4320000.0
	moonTurns     = 57753336.0
	apsisTurns    = 488203.0
	moonApsisZero = 90.0
	sunApsis      = 77.28
	// Sizes of the correction circles in degrees (2.34).
	sunEven  = 14.0
	sunOdd   = 13.0 + 40.0/60
	moonEven = 32.0
	moonOdd  = 31.0 + 40.0/60

	unixEpochJD = 2440587.5
)

// Positions are sidereal longitudes in degrees, 0-360, on the book's zodiac.
type Positions struct {
	Sun      float64 `json:"sun_longitude"`
	Moon     float64 `json:"moon_longitude"`
	MeanSun  float64 `json:"mean_sun_longitude"`
	MeanMoon float64 `json:"mean_moon_longitude"`
}

// At returns the book's Sun and Moon at the instant t.
func At(t time.Time) Positions {
	jd := unixEpochJD + float64(t.Unix())/86400
	days := jd - epochJD + ujjainLongitude/360
	mean := func(turns float64) float64 {
		return normalize(math.Mod(days*turns/civilDays, 1) * 360)
	}
	sun, moon := mean(sunTurns), mean(moonTurns)
	moonApsis := normalize(moonApsisZero + mean(apsisTurns))
	return Positions{
		Sun:      correct(sun, sunApsis, sunEven, sunOdd),
		Moon:     correct(moon, moonApsis, moonEven, moonOdd),
		MeanSun:  sun,
		MeanMoon: moon,
	}
}

// NextElongation returns the first time at or after from when the book's Moon
// minus Sun reaches degrees, to within a second. The book's Moon always gains on
// its Sun, by less than 180 degrees in one search step, and laps it in under 31
// days, so the search always finds it.
func NextElongation(from time.Time, degrees float64) time.Time {
	const step = 6 * time.Hour
	past := func(t time.Time) float64 {
		p := At(t)
		return math.Remainder(p.Moon-p.Sun-degrees, 360)
	}
	lo, before := from, past(from)
	if before == 0 {
		return from
	}
	hi := lo.Add(step)
	for {
		after := past(hi)
		// The jump from +180 to -180 goes the other way, so it does not match.
		if before < 0 && after >= 0 {
			break
		}
		lo, before, hi = hi, after, hi.Add(step)
	}
	for hi.Sub(lo) > time.Second {
		mid := lo.Add(hi.Sub(lo) / 2)
		if past(mid) < 0 {
			lo = mid
		} else {
			hi = mid
		}
	}
	return hi
}

// correct moves a mean longitude to the true one. The circle shrinks from its
// even size to its odd size as the distance from the apsis nears 90 degrees.
func correct(mean, apsis, even, odd float64) float64 {
	sinK := math.Sin((mean - apsis) * math.Pi / 180)
	circle := even - (even-odd)*math.Abs(sinK)
	return normalize(mean - math.Asin(circle/360*sinK)*180/math.Pi)
}

func normalize(degrees float64) float64 {
	return math.Mod(math.Mod(degrees, 360)+360, 360)
}
