package panchangam

import (
	"context"
	"fmt"

	"github.com/naren-m/panchangam/astronomy"
	ppb "github.com/naren-m/panchangam/proto"
)

func (s *PanchangamServer) fetchPanchangamData(ctx context.Context, req *ppb.GetPanchangamRequest) (*ppb.PanchangamData, error) {
	ctx, span := s.observer.CreateSpan(ctx, "fetchPanchangamData")
	defer span.End()

	logger.InfoContext(ctx, "Starting panchangam data fetch",
		"operation", "fetchPanchangamData",
		"date", req.Date,
		"location", fmt.Sprintf("%.4f,%.4f", req.Latitude, req.Longitude),
	)

	span.SetAttributes(
		traceAttribute("operation", "fetchPanchangamData"),
		traceAttribute("date", req.Date),
		traceAttribute("location", fmt.Sprintf("%.4f,%.4f", req.Latitude, req.Longitude)),
	)

	requestTime, err := parseRequestTime(ctx, req, span)
	if err != nil {
		return nil, err
	}

	location := requestLocation(req)
	logger.DebugContext(ctx, "Starting astronomical calculations",
		"location", fmt.Sprintf("%.4f,%.4f", location.Latitude, location.Longitude))

	sunTimes, err := calculateSunTimes(ctx, span, requestTime.date, location)
	if err != nil {
		return nil, err
	}

	nextSunTimes, err := calculateSunTimes(ctx, span, requestTime.date.AddDate(0, 0, 1), location)
	if err != nil {
		return nil, err
	}

	limbIntervals, err := astronomy.CalculateLimbIntervals(ctx, s.ephemerisManager, sunTimes.Sunrise, nextSunTimes.Sunrise)
	if err != nil {
		return nil, recordRequiredElementError(ctx, span, "limb intervals", "limb_intervals_calculation", "failed to calculate limb intervals", err)
	}

	muhurtas := astronomy.SplitMuhurtas(sunTimes.Sunrise, sunTimes.Sunset, nextSunTimes.Sunrise)

	calculationTime := requestTime.calculationTime
	if !requestTime.hasClockTime {
		calculationTime = sunTimes.Sunrise.In(requestTime.timezoneLocation)
	}

	elements, err := s.calculateRequiredElements(ctx, span, req.Date, calculationTime, requestTime.date, location, req.Region)
	if err != nil {
		return nil, err
	}

	logger.InfoContext(ctx, "Building panchangam data response with real calculations",
		"operation", "buildResponse",
		"date", req.Date,
		"tithi", elements.tithi.Name,
		"nakshatra", elements.nakshatra.Name,
		"raasi", elements.raasi,
		"yoga", elements.yoga.Name,
		"karana", elements.karana.Name,
		"vara", elements.vara.Name,
		"sunrise", sunTimes.Sunrise.Format("15:04:05"),
		"sunset", sunTimes.Sunset.Format("15:04:05"))

	optionalData := calculateOptionalPanchangamData(ctx, s.ephemerisManager, requestTime.date, sunTimes.Sunrise, nextSunTimes.Sunrise, location, elements.tithi.Number, calculationTime)
	names := offeredNames(s.nameTables, req.Locale)
	data := buildPanchangamData(ctx, requestTime, sunTimes, localizeElements(elements, names), optionalData,
		localizeIntervals(limbIntervals, names), muhurtas)
	data.RegionalMonth = buildRegionalMonth(ctx, req.Region, optionalData.sunSign, optionalData.lunarMonth)

	logger.InfoContext(ctx, "Panchangam data fetched successfully",
		"operation", "fetchPanchangamData",
		"date", data.Date,
		"tithi", data.Tithi,
		"nakshatra", data.Nakshatra,
		"events_count", len(data.Events),
		"limb_intervals_count", len(data.LimbIntervals),
		"muhurtas_count", len(data.Muhurtas))

	span.AddEvent("Data fetch completed", traceAttributes(
		"success", "true",
		"events_count", fmt.Sprintf("%d", len(data.Events)),
	)...)

	return data, nil
}

func requestLocation(req *ppb.GetPanchangamRequest) astronomy.Location {
	return astronomy.Location{
		Latitude:  req.Latitude,
		Longitude: req.Longitude,
	}
}
