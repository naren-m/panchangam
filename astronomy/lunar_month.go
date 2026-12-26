package astronomy

import (
	"context"
	"fmt"
	"math"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"go.opentelemetry.io/otel/attribute"

	"github.com/naren-m/panchangam/observability"
)

// amantaMonthNames lists the Amanta lunar months by the Sun's sidereal sign (0 = Mesha)
// at the new moon that starts the month: Mesha -> Vaishakha, ..., Meena -> Chaitra.
var amantaMonthNames = [12]string{
	"Vaishakha", "Jyeshtha", "Ashadha", "Shravana", "Bhadrapada", "Ashwin",
	"Kartik", "Margashirsha", "Pausha", "Magha", "Phalguna", "Chaitra",
}

const (
	meanSynodicMonthDays = 29.530588
	// Moon gains on the Sun by about this many degrees per day.
	meanElongationRateDegPerDay = 360.0 / meanSynodicMonthDays
)

// LunarMonth is the Amanta lunar month in force at an instant.
type LunarMonth struct {
	Name         string    // e.g. "Jyeshtha"; the same name is used for an adhika month and the nija month after it
	IsAdhika     bool      // true when the next new moon has the Sun in the same sidereal sign
	Paksha       string    // "Shukla" or "Krishna" at the queried instant
	NewMoon      time.Time // new moon that starts the month
	NextNewMoon  time.Time // new moon that ends the month
	SunSignIndex int       // sidereal sign of the Sun at NewMoon, 0 = Mesha
}

// DisplayName returns the month name, prefixed with "Adhika " in an adhika month.
func (m *LunarMonth) DisplayName() string {
	if m.IsAdhika {
		return "Adhika " + m.Name
	}
	return m.Name
}

// LunarMonthCalculator finds Amanta lunar months from the ephemeris.
type LunarMonthCalculator struct {
	ephemerisManager *ephemeris.Manager
	observer         observability.ObserverInterface
}

// NewLunarMonthCalculator creates a LunarMonthCalculator.
func NewLunarMonthCalculator(manager *ephemeris.Manager) *LunarMonthCalculator {
	return &LunarMonthCalculator{ephemerisManager: manager, observer: observability.Observer()}
}

// elongation returns Moon - Sun tropical longitude in [0, 360) and the Sun's tropical longitude.
func (c *LunarMonthCalculator) elongation(ctx context.Context, t time.Time) (float64, float64, error) {
	positions, err := c.ephemerisManager.GetPlanetaryPositions(ctx, ephemeris.TimeToJulianDay(t))
	if err != nil {
		return 0, 0, fmt.Errorf("failed to get planetary positions: %w", err)
	}
	return normalizeLongitude(positions.Moon.Longitude - positions.Sun.Longitude), positions.Sun.Longitude, nil
}

// refineNewMoon moves guess to the nearest instant where the elongation is 0.
func (c *LunarMonthCalculator) refineNewMoon(ctx context.Context, guess time.Time) (time.Time, float64, error) {
	t := guess
	for i := 0; i < 8; i++ {
		e, sun, err := c.elongation(ctx, t)
		if err != nil {
			return time.Time{}, 0, err
		}
		signed := e
		if signed > 180 {
			signed -= 360
		}
		if math.Abs(signed) < 1e-4 {
			return t, sun, nil
		}
		t = t.Add(-time.Duration(signed / meanElongationRateDegPerDay * 24 * float64(time.Hour)))
	}
	_, sun, err := c.elongation(ctx, t)
	return t, sun, err
}

func (c *LunarMonthCalculator) newMoonBefore(ctx context.Context, t time.Time) (time.Time, float64, error) {
	e, _, err := c.elongation(ctx, t)
	if err != nil {
		return time.Time{}, 0, err
	}
	// Elongation is the angle since the last new moon, so step back by that much.
	guess := t.Add(-time.Duration(e / meanElongationRateDegPerDay * 24 * float64(time.Hour)))
	nm, sun, err := c.refineNewMoon(ctx, guess)
	if err != nil {
		return time.Time{}, 0, err
	}
	if nm.After(t) { // refinement overshot across the new moon
		return c.refineNewMoon(ctx, nm.Add(-time.Duration(meanSynodicMonthDays*24*float64(time.Hour))))
	}
	return nm, sun, nil
}

// LunarMonthAt returns the Amanta lunar month in force at t.
func (c *LunarMonthCalculator) LunarMonthAt(ctx context.Context, t time.Time) (*LunarMonth, error) {
	ctx, span := c.observer.CreateSpan(ctx, "LunarMonthCalculator.LunarMonthAt")
	defer span.End()

	nm, sun, err := c.newMoonBefore(ctx, t)
	if err != nil {
		span.RecordError(err)
		return nil, err
	}
	next, nextSun, err := c.refineNewMoon(ctx, nm.Add(time.Duration(meanSynodicMonthDays*24*float64(time.Hour))))
	if err != nil {
		span.RecordError(err)
		return nil, err
	}

	sign := int(SiderealLongitude(sun, nm) / 30)
	nextSign := int(SiderealLongitude(nextSun, next) / 30)

	e, _, err := c.elongation(ctx, t)
	if err != nil {
		span.RecordError(err)
		return nil, err
	}
	paksha := "Shukla"
	if int(e/12)+1 > 15 {
		paksha = "Krishna"
	}

	month := &LunarMonth{
		Name:         amantaMonthNames[sign],
		IsAdhika:     sign == nextSign,
		Paksha:       paksha,
		NewMoon:      nm,
		NextNewMoon:  next,
		SunSignIndex: sign,
	}
	span.SetAttributes(
		attribute.String("lunar_month", month.DisplayName()),
		attribute.String("paksha", paksha),
		attribute.Bool("is_adhika", month.IsAdhika),
	)
	return month, nil
}
