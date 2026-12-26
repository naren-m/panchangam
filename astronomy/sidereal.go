package astronomy

import "time"

// SiderealLongitude converts a tropical longitude to the Lahiri sidereal zodiac.
func SiderealLongitude(tropicalLongitude float64, date time.Time) float64 {
	return normalizeLongitude(tropicalLongitude - LahiriAyanamsha(date))
}

// LahiriAyanamsha returns the Lahiri ayanamsha in degrees for date.
func LahiriAyanamsha(date time.Time) float64 {
	year := decimalYear(date)
	return 23.852778 + ((year - 2000.0) * 0.013969)
}

// NakshatraAndPada returns the nakshatra (1-27) and pada (1-4) of a sidereal
// longitude in [0, 360).
func NakshatraAndPada(siderealLongitude float64) (nakshatra, pada int) {
	span := 360.0 / 27.0
	nakshatra = min(max(int(siderealLongitude/span)+1, 1), 27)
	within := siderealLongitude - float64(nakshatra-1)*span
	pada = min(max(int(within/(span/4))+1, 1), 4)
	return nakshatra, pada
}

func decimalYear(date time.Time) float64 {
	start := time.Date(date.Year(), time.January, 1, 0, 0, 0, 0, date.Location())
	end := time.Date(date.Year()+1, time.January, 1, 0, 0, 0, 0, date.Location())
	return float64(date.Year()) + date.Sub(start).Seconds()/end.Sub(start).Seconds()
}
