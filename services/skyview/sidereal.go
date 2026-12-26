package skyview

import (
	"fmt"
	"math"
	"time"

	"github.com/naren-m/panchangam/astronomy"
)

const (
	ayanamsaName = "Lahiri"
	// nodeMethodMean marks Rahu and Ketu as the mean, not the true, lunar node.
	nodeMethodMean = "mean"
	// retrogradeHalfStepDays is 12 hours.
	retrogradeHalfStepDays = 0.5
)

// SiderealPosition is a point on the Lahiri sidereal zodiac.
type SiderealPosition struct {
	SiderealLongitude float64 `json:"sidereal_longitude"` // degrees, 0-360
	Sign              int     `json:"sign"`               // 1-12
	Nakshatra         int     `json:"nakshatra"`          // 1-27
	Pada              int     `json:"pada"`               // 1-4
	// Retrograde is true when the longitude falls over the 24 hours around the
	// moment. Uranus and Neptune use mean motion here, so they never show it.
	Retrograde bool `json:"retrograde"`
}

// setSidereal fills every field except Retrograde from a tropical longitude.
func (p *SiderealPosition) setSidereal(tropical float64, t time.Time) {
	p.SiderealLongitude = astronomy.SiderealLongitude(tropical, t)
	p.Sign = int(p.SiderealLongitude/30)%12 + 1
	p.Nakshatra, p.Pada = astronomy.NakshatraAndPada(p.SiderealLongitude)
}

// Ayanamsa names the sidereal offset and gives its value.
type Ayanamsa struct {
	Name    string  `json:"name"`
	Degrees float64 `json:"degrees"`
}

// LunarNodes holds Rahu (ascending node) and Ketu (exactly opposite).
type LunarNodes struct {
	Method string    `json:"method"` // "mean"
	Rahu   LunarNode `json:"rahu"`
	Ketu   LunarNode `json:"ketu"`
}

// LunarNode is one of the two points where the Moon's orbit crosses the ecliptic.
type LunarNode struct {
	Longitude float64 `json:"longitude"` // tropical degrees, 0-360
	SiderealPosition
}

// Lagna is the ecliptic point rising on the eastern horizon.
type Lagna struct {
	SiderealLongitude float64 `json:"sidereal_longitude"` // degrees, 0-360
	Sign              int     `json:"sign"`               // 1-12
}

func isRetrograde(before, after float64) bool {
	return math.Mod(after-before+540, 360)-180 < 0
}

// meanNodeLongitude is the tropical longitude of the Moon's mean ascending node
// (Meeus, Astronomical Algorithms, eq. 47.7).
func meanNodeLongitude(jd float64) float64 {
	T := (jd - 2451545.0) / 36525.0
	omega := 125.0445479 - 1934.1362891*T + 0.0020754*T*T + T*T*T/467441 - T*T*T*T/60616000
	return math.Mod(math.Mod(omega, 360)+360, 360)
}

func lunarNodes(jd float64, t time.Time) LunarNodes {
	rahu := meanNodeLongitude(jd)
	retrograde := isRetrograde(meanNodeLongitude(jd-retrogradeHalfStepDays), meanNodeLongitude(jd+retrogradeHalfStepDays))
	node := func(longitude float64) LunarNode {
		n := LunarNode{Longitude: longitude}
		n.setSidereal(longitude, t)
		n.Retrograde = retrograde
		return n
	}
	return LunarNodes{Method: nodeMethodMean, Rahu: node(rahu), Ketu: node(math.Mod(rahu+180, 360))}
}

// calculateLagna returns the ascendant for a local sidereal time and latitude in
// degrees. Inside the polar circles the ecliptic can lie along the horizon, so
// it returns nil and the reason.
func calculateLagna(lst, latitude float64, t time.Time) (*Lagna, string) {
	limit := 90 - j2000Obliquity
	if math.Abs(latitude) >= limit {
		return nil, fmt.Sprintf("lagna is not defined at or beyond latitude %.2f degrees north or south", limit)
	}
	theta := lst * degToRad
	eps := j2000Obliquity * degToRad
	asc := math.Atan2(math.Cos(theta),
		-(math.Sin(theta)*math.Cos(eps)+math.Tan(latitude*degToRad)*math.Sin(eps))) * radToDeg
	if math.IsNaN(asc) || math.IsInf(asc, 0) {
		return nil, "lagna could not be calculated for this latitude and time"
	}
	var p SiderealPosition
	p.setSidereal(asc, t)
	return &Lagna{SiderealLongitude: p.SiderealLongitude, Sign: p.Sign}, ""
}
