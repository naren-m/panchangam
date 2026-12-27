package panchangam

import (
	"context"

	"github.com/naren-m/panchangam/astronomy"
	ppb "github.com/naren-m/panchangam/proto"
)

// Solar month names by the Sun's sidereal sign, 0 = Mesha.
// Source: Sewell and Dikshit, The Indian Calendar (1896), the solar month names in Table II.
var (
	tamilSolarMonths = [12]string{
		"Chithirai", "Vaikasi", "Aani", "Aadi", "Avani", "Purattasi",
		"Aippasi", "Karthigai", "Margazhi", "Thai", "Maasi", "Panguni",
	}
	malayalamSolarMonths = [12]string{
		"Medam", "Edavam", "Mithunam", "Karkidakam", "Chingam", "Kanni",
		"Thulam", "Vrischikam", "Dhanu", "Makaram", "Kumbham", "Meenam",
	}
	bengaliSolarMonths = [12]string{
		"Boishakh", "Joishtho", "Asharh", "Shrabon", "Bhadro", "Ashwin",
		"Kartik", "Ogrohayon", "Poush", "Magh", "Falgun", "Choitro",
	}
)

// regionalCalendar is how one region names its month. A nil solarMonths means the
// region uses the Amanta lunar month.
type regionalCalendar struct {
	calendar    string
	convention  string
	solarMonths *[12]string
}

var bengaliCalendar = regionalCalendar{"Bengali solar month", "The year starts with Boishakh.", &bengaliSolarMonths}

var regionalCalendars = map[string]regionalCalendar{
	"Tamil Nadu":  {"Tamil solar month", "The year starts with Chithirai.", &tamilSolarMonths},
	"Kerala":      {"Malayalam solar month", "The year starts with Chingam.", &malayalamSolarMonths},
	"West Bengal": bengaliCalendar,
	"Bengal":      bengaliCalendar,
	"Gujarat":     {"Gujarati Amanta lunar month", "The year starts with Kartik.", nil},
	"Maharashtra": {"Marathi Amanta lunar month", "The year starts with Chaitra.", nil},
}

// buildRegionalMonth returns the month as region names it; nil for other regions or
// when the month could not be worked out.
//
// A solar month is the sign the Sun is in at the queried instant. The regional rules
// for which civil day starts a month when the Sun changes sign are not applied.
func buildRegionalMonth(ctx context.Context, region string, sunSign *int, lunar *astronomy.MonthNames) *ppb.RegionalMonth {
	rc, ok := regionalCalendars[region]
	if !ok {
		return nil
	}
	var name string
	switch {
	case rc.solarMonths != nil && sunSign != nil:
		name = rc.solarMonths[*sunSign]
	case rc.solarMonths == nil && lunar != nil:
		name = lunar.Amanta
	default:
		return nil
	}
	logger.DebugContext(ctx, "Named regional month", "region", region, "calendar", rc.calendar, "month", name)
	return &ppb.RegionalMonth{Name: name, Calendar: rc.calendar, Convention: rc.convention}
}
