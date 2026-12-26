package astronomy

import (
	"context"
	"math"
	"time"

	"github.com/naren-m/panchangam/observability"
	"go.opentelemetry.io/otel/attribute"
)

// CalculateLunarTimes calculates moonrise and moonset times for a given location and date
func CalculateLunarTimes(loc Location, date time.Time) (*LunarTimes, error) {
	return CalculateLunarTimesWithContext(context.Background(), loc, date)
}

const (
	lunarSampleStep      = 15 * time.Minute
	lunarBisectTolerance = 10 * time.Second
	lunarRefractionDeg   = 34.0 / 60.0 // standard horizon refraction
	earthEquatorialKm    = 6378.14
	moonRadiusKm         = 1737.4
)

// lunarUpperLimbAltitude returns the Moon's topocentric altitude of the upper limb, corrected
// for standard refraction, in degrees. It is zero at the instant of moonrise or moonset.
func lunarUpperLimbAltitude(ctx context.Context, loc Location, t time.Time) float64 {
	jd := float64(t.UnixNano())/8.64e13 + 2440587.5
	pos := calculateLunarPositionJD(ctx, jd)

	// Greenwich mean sidereal time plus east longitude gives local sidereal time.
	lst := math.Mod(280.46061837+360.98564736629*(jd-2451545.0)+loc.Longitude, 360.0)
	ha := (lst - pos.RightAscension) * DegToRad
	lat := loc.Latitude * DegToRad
	dec := pos.Declination * DegToRad

	geoAlt := math.Asin(math.Sin(lat)*math.Sin(dec) + math.Cos(lat)*math.Cos(dec)*math.Cos(ha))
	parallax := math.Asin(earthEquatorialKm / pos.Distance)
	topoAlt := geoAlt - math.Asin(math.Sin(parallax)*math.Cos(geoAlt))
	semidiameter := math.Asin(moonRadiusKm / pos.Distance)

	return (topoAlt+semidiameter)*RadToDeg + lunarRefractionDeg
}

// CalculateLunarTimesWithContext finds moonrise and moonset within the local calendar day of date
// (midnight to the next midnight in date's location). The altitude of the Moon's upper limb is
// sampled through the day and each sign change is bisected. A missing event is reported with
// HasMoonrise or HasMoonset false and a zero time.
func CalculateLunarTimesWithContext(ctx context.Context, loc Location, date time.Time) (*LunarTimes, error) {
	observer := observability.Observer()
	ctx, span := observer.CreateSpan(ctx, "CalculateLunarTimes")
	defer span.End()

	span.SetAttributes(
		attribute.Float64("location.latitude", loc.Latitude),
		attribute.Float64("location.longitude", loc.Longitude),
		attribute.String("date", date.Format("2006-01-02")),
		attribute.String("timezone", date.Location().String()),
	)

	year, month, day := date.Date()
	start := time.Date(year, month, day, 0, 0, 0, 0, date.Location())
	end := time.Date(year, month, day+1, 0, 0, 0, 0, date.Location())

	result := &LunarTimes{}
	prevT := start
	prevAlt := lunarUpperLimbAltitude(ctx, loc, prevT)
	result.IsVisible = prevAlt > 0

	for prevT.Before(end) && !(result.HasMoonrise && result.HasMoonset) {
		t := prevT.Add(lunarSampleStep)
		if t.After(end) {
			t = end
		}
		alt := lunarUpperLimbAltitude(ctx, loc, t)
		if (prevAlt <= 0) != (alt <= 0) {
			rising := alt > 0
			if rising && !result.HasMoonrise || !rising && !result.HasMoonset {
				crossing := bisectLunarCrossing(ctx, loc, prevT, t, rising)
				if rising {
					result.Moonrise, result.HasMoonrise = crossing, true
				} else {
					result.Moonset, result.HasMoonset = crossing, true
				}
			}
		}
		prevT, prevAlt = t, alt
	}
	if result.HasMoonrise || result.HasMoonset {
		result.IsVisible = true
	}

	span.SetAttributes(
		attribute.Bool("has_moonrise", result.HasMoonrise),
		attribute.Bool("has_moonset", result.HasMoonset),
		attribute.Bool("is_visible", result.IsVisible),
	)
	if result.HasMoonrise {
		span.SetAttributes(attribute.String("final_moonrise", result.Moonrise.Format("15:04:05")))
	}
	if result.HasMoonset {
		span.SetAttributes(attribute.String("final_moonset", result.Moonset.Format("15:04:05")))
	}

	return result, nil
}

// bisectLunarCrossing narrows a horizon crossing between lo and hi to lunarBisectTolerance.
func bisectLunarCrossing(ctx context.Context, loc Location, lo, hi time.Time, rising bool) time.Time {
	for hi.Sub(lo) > lunarBisectTolerance {
		mid := lo.Add(hi.Sub(lo) / 2)
		if (lunarUpperLimbAltitude(ctx, loc, mid) > 0) == rising {
			hi = mid
		} else {
			lo = mid
		}
	}
	return lo.Add(hi.Sub(lo) / 2)
}
