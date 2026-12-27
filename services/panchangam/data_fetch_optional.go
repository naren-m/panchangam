package panchangam

import (
	"context"
	"time"

	"github.com/naren-m/panchangam/astronomy"
	"github.com/naren-m/panchangam/astronomy/ephemeris"
)

type optionalPanchangamData struct {
	lunarTimes         *astronomy.LunarTimes
	lunarPhase         *astronomy.LunarPhase
	traditionalPeriods *astronomy.TraditionalPeriods
	festivals          []string
	lunarMonth         *astronomy.MonthNames
	sunSign            *int // sidereal sign of the Sun at the lunar month's moment, 0 = Mesha
}

func calculateOptionalPanchangamData(ctx context.Context, manager *ephemeris.Manager, date, sunrise, nextSunrise time.Time, location astronomy.Location, tithiNumber int, monthAt time.Time) optionalPanchangamData {
	logger.DebugContext(ctx, "Calculating lunar times")
	lunarTimes, err := astronomy.CalculateLunarTimesWithContext(ctx, location, date)
	if err != nil {
		logger.WarnContext(ctx, "Failed to calculate lunar times", "error", err)
	}

	lunarPhase, err := astronomy.CalculateLunarPhaseWithContext(ctx, manager, sunrise, nextSunrise)
	if err != nil {
		logger.WarnContext(ctx, "Failed to calculate lunar phase", "error", err)
	}

	logger.DebugContext(ctx, "Calculating traditional periods")
	traditionalPeriods, err := astronomy.CalculateTraditionalPeriodsWithContext(ctx, location, date)
	if err != nil {
		logger.WarnContext(ctx, "Failed to calculate traditional periods", "error", err)
	}

	logger.DebugContext(ctx, "Calculating festivals for date")
	festivals, err := astronomy.GetFestivalNamesForDate(ctx, manager, date, location, tithiNumber)
	if err != nil {
		logger.WarnContext(ctx, "Failed to calculate festivals", "error", err)
		festivals = []string{}
	}

	monthCalculator := astronomy.NewLunarMonthCalculator(manager)
	lunarMonth, err := monthCalculator.MonthNamesAt(ctx, monthAt)
	if err != nil {
		logger.WarnContext(ctx, "Failed to calculate lunar month", "error", err)
	}

	var sunSign *int
	if sign, err := monthCalculator.SunSignAt(ctx, monthAt); err != nil {
		logger.WarnContext(ctx, "Failed to calculate the Sun's sign", "error", err)
	} else {
		sunSign = &sign
	}

	return optionalPanchangamData{
		lunarTimes:         lunarTimes,
		lunarPhase:         lunarPhase,
		traditionalPeriods: traditionalPeriods,
		festivals:          festivals,
		lunarMonth:         lunarMonth,
		sunSign:            sunSign,
	}
}
