package panchangam

import (
	"context"
	"fmt"
	"math"
	"time"

	"github.com/naren-m/panchangam/astronomy"
	ppb "github.com/naren-m/panchangam/proto"
)

func buildPanchangamData(
	ctx context.Context,
	requestTime *panchangamRequestTime,
	sunTimes *astronomy.SunTimes,
	elements *panchangamElements,
	optionalData optionalPanchangamData,
	limbIntervals []astronomy.LimbInterval,
	muhurtas []astronomy.Muhurta,
) *ppb.PanchangamData {
	localSunrise := sunTimes.Sunrise.In(requestTime.timezoneLocation)
	localSunset := sunTimes.Sunset.In(requestTime.timezoneLocation)
	events := buildPanchangamEvents(requestTime.timezoneLocation, localSunrise, localSunset, elements, optionalData)

	logger.DebugContext(ctx, "Sun times converted to local timezone",
		"utc_sunrise", sunTimes.Sunrise.Format("15:04:05 MST"),
		"utc_sunset", sunTimes.Sunset.Format("15:04:05 MST"),
		"local_sunrise", localSunrise.Format("15:04:05 MST"),
		"local_sunset", localSunset.Format("15:04:05 MST"),
		"timezone", requestTime.timezoneLocation.String())

	tithiDisplay := fmt.Sprintf("%s - %s Paksha Day %d (%s)",
		elements.tithi.TraditionalName,
		elements.tithi.Paksha,
		elements.tithi.PakshaDay,
		elements.calendarSystem)

	return &ppb.PanchangamData{
		Date:           requestTime.responseDate,
		Tithi:          tithiDisplay,
		Nakshatra:      fmt.Sprintf("%s (%d)", elements.nakshatra.Name, elements.nakshatra.Number),
		Yoga:           fmt.Sprintf("%s (%d)", elements.yoga.Name, elements.yoga.Number),
		Karana:         fmt.Sprintf("%s (%d)", elements.karana.Name, elements.karana.Number),
		SunriseTime:    localSunrise.Format("15:04:05"),
		SunsetTime:     localSunset.Format("15:04:05"),
		Events:         events,
		Timezone:       requestTime.timezoneLocation.String(),
		TimezoneOffset: requestTime.timezoneInfo.Formatted,
		IsDst:          requestTime.timezoneInfo.IsDST,
		LimbIntervals:  buildLimbIntervals(requestTime.timezoneLocation, limbIntervals),
		Muhurtas:       buildMuhurtas(requestTime.timezoneLocation, muhurtas),
		Festivals:      buildFestivals(optionalData.festivals),
		LunarMonth:     buildLunarMonth(optionalData.lunarMonth),
	}
}

// buildLunarMonth converts the month names to proto; nil when they could not be worked out.
func buildLunarMonth(month *astronomy.MonthNames) *ppb.LunarMonth {
	if month == nil {
		return nil
	}
	return &ppb.LunarMonth{
		Amanta:                      month.Amanta,
		Purnimanta:                  month.Purnimanta,
		AmantaFullMoonNakshatra:     int32(month.AmantaFullMoonNakshatra),     // #nosec G115 -- 1 to 27
		PurnimantaFullMoonNakshatra: int32(month.PurnimantaFullMoonNakshatra), // #nosec G115 -- 1 to 27
	}
}

// buildFestivals returns the two lines for each main festival among names.
func buildFestivals(names []string) []*ppb.FestivalInfo {
	var out []*ppb.FestivalInfo
	for _, f := range astronomy.GetFestivalInfo(names) {
		out = append(out, &ppb.FestivalInfo{Name: f.Name, What: f.What, How: f.How})
	}
	return out
}

// buildMuhurtas converts the 30 muhurtas to proto, with RFC 3339 times in the
// request's local zone.
func buildMuhurtas(loc *time.Location, muhurtas []astronomy.Muhurta) []*ppb.Muhurta {
	out := make([]*ppb.Muhurta, 0, len(muhurtas))
	for _, m := range muhurtas {
		out = append(out, &ppb.Muhurta{
			Number:  int32(m.Number), // #nosec G115 -- 1 to 30
			Name:    m.Name,
			IsNight: m.Night,
			Start:   m.Start.In(loc).Format(time.RFC3339),
			End:     m.End.In(loc).Format(time.RFC3339),
		})
	}
	return out
}

// buildLimbIntervals converts limb intervals to proto, with RFC 3339 times in
// the request's local zone.
func buildLimbIntervals(loc *time.Location, intervals []astronomy.LimbInterval) []*ppb.LimbInterval {
	out := make([]*ppb.LimbInterval, 0, len(intervals))
	for _, interval := range intervals {
		if interval.Number < 0 || interval.Number > math.MaxInt32 {
			continue
		}
		out = append(out, &ppb.LimbInterval{
			Kind:   string(interval.Kind),
			Number: int32(interval.Number),
			Name:   interval.Name,
			Start:  interval.Start.In(loc).Format(time.RFC3339),
			End:    interval.End.In(loc).Format(time.RFC3339),
		})
	}
	return out
}

func buildPanchangamEvents(
	loc *time.Location,
	localSunrise time.Time,
	localSunset time.Time,
	elements *panchangamElements,
	optionalData optionalPanchangamData,
) []*ppb.PanchangamEvent {
	tithiStart := elements.tithi.StartTime.In(loc)
	tithiEnd := elements.tithi.EndTime.In(loc)
	if !tithiEnd.After(tithiStart) {
		tithiEnd = tithiEnd.Add(24 * time.Hour)
	}

	events := []*ppb.PanchangamEvent{
		{
			Name:      "Sunrise",
			Time:      localSunrise.Format("15:04:05"),
			EventType: "SUNRISE",
		},
		{
			Name:      "Sunset",
			Time:      localSunset.Format("15:04:05"),
			EventType: "SUNSET",
		},
		{
			Name:      fmt.Sprintf("Tithi: %s (%s Paksha)", elements.tithi.TraditionalName, elements.tithi.Paksha),
			Time:      tithiStart.Format("15:04:05"),
			EventType: "TITHI",
		},
		{
			Name:      fmt.Sprintf("Tithi starts: %s", elements.tithi.TraditionalName),
			Time:      tithiStart.Format("15:04:05"),
			EventType: "TITHI_START",
		},
		{
			Name:      fmt.Sprintf("Tithi ends: %s", elements.tithi.TraditionalName),
			Time:      tithiEnd.Format("15:04:05"),
			EventType: "TITHI_END",
		},
		{
			Name:      fmt.Sprintf("Nakshatra: %s", elements.nakshatra.Name),
			Time:      elements.nakshatra.StartTime.In(loc).Format("15:04:05"),
			EventType: "NAKSHATRA",
		},
		{
			Name:      fmt.Sprintf("Raasi: %s", elements.raasi),
			Time:      "00:00:00",
			EventType: "RAASI",
		},
		{
			Name:      fmt.Sprintf("Yoga: %s", elements.yoga.Name),
			Time:      elements.yoga.StartTime.In(loc).Format("15:04:05"),
			EventType: "YOGA",
		},
		{
			Name:      fmt.Sprintf("Karana: %s", elements.karana.Name),
			Time:      elements.karana.StartTime.In(loc).Format("15:04:05"),
			EventType: "KARANA",
		},
		{
			Name:      fmt.Sprintf("Vara: %s", elements.vara.Name),
			Time:      localSunrise.Format("15:04:05"),
			EventType: "VARA",
		},
	}

	if lt := optionalData.lunarTimes; lt != nil {
		if lt.HasMoonrise {
			events = append(events, &ppb.PanchangamEvent{
				Name:      "Moonrise",
				Time:      lt.Moonrise.Format("15:04:05"),
				EventType: "MOONRISE",
			})
		}
		if lt.HasMoonset {
			events = append(events, &ppb.PanchangamEvent{
				Name:      "Moonset",
				Time:      lt.Moonset.Format("15:04:05"),
				EventType: "MOONSET",
			})
		}
	}

	if optionalData.lunarPhase != nil {
		events = append(events, &ppb.PanchangamEvent{
			Name:      fmt.Sprintf("Moon Phase: %s (%.1f%% illuminated)", optionalData.lunarPhase.Name, optionalData.lunarPhase.Illumination),
			Time:      "00:00:00",
			EventType: "MOON_PHASE",
		})
	}

	if optionalData.traditionalPeriods != nil {
		events = append(events,
			&ppb.PanchangamEvent{
				Name:      "Rahu Kalam",
				Time:      optionalData.traditionalPeriods.RahuKalam.Start.Format("15:04:05"),
				EventType: "RAHU_KALAM",
			},
			&ppb.PanchangamEvent{
				Name:      "Yamagandam",
				Time:      optionalData.traditionalPeriods.Yamagandam.Start.Format("15:04:05"),
				EventType: "YAMAGANDAM",
			},
			&ppb.PanchangamEvent{
				Name:      "Gulika Kalam",
				Time:      optionalData.traditionalPeriods.GulikaKalam.Start.Format("15:04:05"),
				EventType: "GULIKA_KALAM",
			},
		)

		if optionalData.traditionalPeriods.AbhijitMuhurta.Auspicious {
			events = append(events, &ppb.PanchangamEvent{
				Name:      "Abhijit Muhurta",
				Time:      optionalData.traditionalPeriods.AbhijitMuhurta.Start.Format("15:04:05"),
				EventType: "ABHIJIT_MUHURTA",
			})
		}
	}

	for _, festival := range optionalData.festivals {
		events = append(events, &ppb.PanchangamEvent{
			Name:      fmt.Sprintf("Festival: %s", festival),
			Time:      "00:00:00",
			EventType: "FESTIVAL",
		})
	}

	return events
}
