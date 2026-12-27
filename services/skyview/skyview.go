package skyview

import (
	"context"
	"fmt"
	"log/slog"
	"math"
	"sync"
	"time"

	"github.com/naren-m/panchangam/astronomy"
	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/naren-m/panchangam/astronomy/suryasiddhanta"
)

// Observer represents the observer's location on Earth
type Observer struct {
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
	Altitude  float64 `json:"altitude"` // in meters
	Timezone  string  `json:"timezone"`
}

// CelestialBody represents a celestial object in the sky
type CelestialBody struct {
	ID               string                 `json:"id"`
	Name             string                 `json:"name"`
	SanskritName     string                 `json:"sanskrit_name"`
	HindiName        string                 `json:"hindi_name"`
	Type             string                 `json:"type"` // sun, moon, planet
	EclipticCoords   EclipticCoordinates    `json:"ecliptic_coords"`
	EquatorialCoords *EquatorialCoordinates `json:"equatorial_coords,omitempty"`
	HorizontalCoords *HorizontalCoordinates `json:"horizontal_coords,omitempty"`
	Magnitude        float64                `json:"magnitude"`
	Color            string                 `json:"color"`
	IsVisible        bool                   `json:"is_visible"`
	RiseTime         *time.Time             `json:"rise_time,omitempty"`
	SetTime          *time.Time             `json:"set_time,omitempty"`
	TransitTime      *time.Time             `json:"transit_time,omitempty"`
	Metadata         map[string]interface{} `json:"metadata,omitempty"`
	// Topocentric is where the Sun or Moon is seen from the observer's place
	// rather than from the Earth's centre, without refraction. Its distance is
	// from the place. It is nil for the planets.
	Topocentric *HorizontalCoordinates `json:"topocentric,omitempty"`
	SiderealPosition
}

// EclipticCoordinates represents ecliptic coordinates
type EclipticCoordinates struct {
	Longitude float64 `json:"longitude"` // degrees
	Latitude  float64 `json:"latitude"`  // degrees
	Distance  float64 `json:"distance"`  // AU
}

// EquatorialCoordinates represents equatorial coordinates
type EquatorialCoordinates struct {
	RightAscension float64 `json:"right_ascension"` // degrees
	Declination    float64 `json:"declination"`     // degrees
	Distance       float64 `json:"distance"`        // AU
}

// HorizontalCoordinates represents horizontal (alt-az) coordinates
type HorizontalCoordinates struct {
	Azimuth  float64 `json:"azimuth"`  // degrees from north
	Altitude float64 `json:"altitude"` // degrees above horizon
	Distance float64 `json:"distance"` // AU
}

// SkyViewResponse represents the complete sky view data
type SkyViewResponse struct {
	Timestamp         time.Time       `json:"timestamp"`
	Observer          Observer        `json:"observer"`
	Bodies            []CelestialBody `json:"bodies"`
	VisibleBodies     []CelestialBody `json:"visible_bodies"`
	JulianDay         float64         `json:"julian_day"`
	LocalSiderealTime float64         `json:"local_sidereal_time"`
	// Ayanamsa is the offset used for every sidereal value in the response.
	Ayanamsa Ayanamsa `json:"ayanamsa"`
	// Nodes holds Rahu and Ketu. They are points, so they are not listed in Bodies.
	Nodes LunarNodes `json:"nodes"`
	// Lagna is absent when it is not defined; LagnaUnavailableReason then says why.
	Lagna                  *Lagna `json:"lagna,omitempty"`
	LagnaUnavailableReason string `json:"lagna_unavailable_reason,omitempty"`
	// AccuracyNote is set when some planet positions are lower accuracy for this date.
	AccuracyNote string `json:"accuracy_note,omitempty"`
	// SuryaSiddhanta is the old book's Sun and Moon, for comparison only.
	SuryaSiddhanta *suryasiddhanta.Positions `json:"surya_siddhanta,omitempty"`
	// TithiChanges are the sky's tithi changes from the sunrise before Timestamp to
	// the next one, each with the book's time. Null means they could not be found.
	TithiChanges []TithiChange `json:"tithi_changes"`
}

// SkyViewService provides sky visualization data
type SkyViewService struct {
	ephemerisProvider ephemeris.EphemerisProvider

	// The last day's tithi changes: a series asks for the same day many times.
	mu  sync.Mutex
	day tithiDay
}

// NewSkyViewService creates a new sky view service
func NewSkyViewService(provider ephemeris.EphemerisProvider) *SkyViewService {
	return &SkyViewService{
		ephemerisProvider: provider,
	}
}

// GetSkyView returns the complete sky view for a given time and observer
func (s *SkyViewService) GetSkyView(ctx context.Context, observer Observer, t time.Time) (*SkyViewResponse, error) {
	if s.ephemerisProvider == nil {
		return nil, fmt.Errorf("ephemeris provider is not initialized")
	}

	// jd is in UT; the positions are asked for in terrestrial time (tt).
	utc := t.UTC()
	jd := ephemeris.JulianDay(DateToJulianDay(utc))
	tt := ephemeris.TerrestrialTime(jd)

	// Get planetary positions from ephemeris
	positions, err := s.ephemerisProvider.GetPlanetaryPositions(ctx, tt)
	if err != nil {
		return nil, fmt.Errorf("failed to get planetary positions: %w", err)
	}

	// Get detailed Moon position for additional metadata
	moonPos, err := s.ephemerisProvider.GetMoonPosition(ctx, tt)
	if err != nil {
		return nil, fmt.Errorf("failed to get moon position: %w", err)
	}

	// Positions half a day either side give the direction of motion.
	before, err := s.ephemerisProvider.GetPlanetaryPositions(ctx, tt-retrogradeHalfStepDays)
	if err != nil {
		return nil, fmt.Errorf("failed to get planetary positions: %w", err)
	}
	after, err := s.ephemerisProvider.GetPlanetaryPositions(ctx, tt+retrogradeHalfStepDays)
	if err != nil {
		return nil, fmt.Errorf("failed to get planetary positions: %w", err)
	}

	// Calculate Local Sidereal Time
	lst := GetLocalSiderealTime(observer.Longitude, utc)

	// Create celestial bodies list
	bodies := []CelestialBody{}
	visibleBodies := []CelestialBody{}

	// Add Sun
	sun := s.createCelestialBody("sun", "Sun", "Surya", "सूर्य", "sun",
		positions.Sun, -26.7, "#ffee00", observer, lst)
	sun.Topocentric = topocentric(*sun.EquatorialCoords, observer, lst)
	bodies = append(bodies, sun)

	// Add Moon
	moon := s.createCelestialBody("moon", "Moon", "Chandra", "चन्द्र", "moon",
		positions.Moon, -12.6, "#ffffff", observer, lst)
	moon.Topocentric = topocentric(*moon.EquatorialCoords, observer, lst)
	moon.Metadata = map[string]interface{}{
		"phase":            moonPos.Phase,
		"illumination":     moonPos.Illumination,
		"phase_angle":      moonPos.PhaseAngle,
		"angular_diameter": moonPos.AngularDiameter,
	}
	bodies = append(bodies, moon)

	// Add planets
	planetData := []struct {
		id           string
		name         string
		sanskritName string
		hindiName    string
		position     ephemeris.Position
		magnitude    float64
		color        string
		before       float64
		after        float64
	}{
		{"mercury", "Mercury", "Budha", "बुध", positions.Mercury, -0.4, "#b8b8b8", before.Mercury.Longitude, after.Mercury.Longitude},
		{"venus", "Venus", "Shukra", "शुक्र", positions.Venus, -4.4, "#ffc649", before.Venus.Longitude, after.Venus.Longitude},
		{"mars", "Mars", "Mangala", "मङ्गल", positions.Mars, -1.5, "#ff6347", before.Mars.Longitude, after.Mars.Longitude},
		{"jupiter", "Jupiter", "Guru", "गुरु", positions.Jupiter, -2.5, "#daa520", before.Jupiter.Longitude, after.Jupiter.Longitude},
		{"saturn", "Saturn", "Shani", "शनि", positions.Saturn, 0.5, "#f4e0b8", before.Saturn.Longitude, after.Saturn.Longitude},
		{"uranus", "Uranus", "Arun", "अरुण", positions.Uranus, 5.7, "#4fd0e0", before.Uranus.Longitude, after.Uranus.Longitude},
		{"neptune", "Neptune", "Varun", "वरुण", positions.Neptune, 7.8, "#4169e1", before.Neptune.Longitude, after.Neptune.Longitude},
	}

	for _, p := range planetData {
		body := s.createCelestialBody(p.id, p.name, p.sanskritName, p.hindiName, "planet",
			p.position, p.magnitude, p.color, observer, lst)
		body.Retrograde = isRetrograde(p.before, p.after)
		bodies = append(bodies, body)
	}

	// The Sun and Moon are never retrograde, so only the planets set the flag above.
	for i := range bodies {
		bodies[i].setSidereal(bodies[i].EclipticCoords.Longitude, utc)
	}
	for _, body := range bodies {
		if body.IsVisible {
			visibleBodies = append(visibleBodies, body)
		}
	}

	lagna, lagnaReason := calculateLagna(lst, observer.Latitude, utc)
	book := suryasiddhanta.At(utc)

	response := &SkyViewResponse{
		Timestamp:         t,
		Observer:          observer,
		Bodies:            bodies,
		VisibleBodies:     visibleBodies,
		JulianDay:         float64(jd),
		LocalSiderealTime: lst,
		Ayanamsa:          Ayanamsa{Name: ayanamsaName, Degrees: astronomy.LahiriAyanamsha(utc)},
		Nodes:             lunarNodes(float64(tt), utc),
		AccuracyNote:      positions.PlanetAccuracyNote,

		Lagna:                  lagna,
		LagnaUnavailableReason: lagnaReason,
		SuryaSiddhanta:         &book,
	}

	// The comparison is extra: without it the rest of the sky view is still right.
	response.TithiChanges, err = s.tithiChanges(ctx, observer, utc)
	if err != nil {
		slog.WarnContext(ctx, "Tithi changes are not available", "error", err, "time", utc)
	}

	return response, nil
}

// The book is never this far from the sky, and a boundary comes back only after
// 29 days, so searching from here finds the matching one.
const bookSearchLead = 3 * 24 * time.Hour

// bookTime is when the book reaches the boundary the sky reaches at sky. It is
// here because only this file may import the book (guard_test.go).
func bookTime(sky time.Time, boundary int) time.Time {
	return suryasiddhanta.NextElongation(sky.Add(-bookSearchLead), float64(boundary)).UTC()
}

// createCelestialBody creates a celestial body with all calculated coordinates
func (s *SkyViewService) createCelestialBody(id, name, sanskritName, hindiName, bodyType string,
	pos ephemeris.Position, magnitude float64, color string, observer Observer, lst float64) CelestialBody {

	// Ecliptic coordinates (from ephemeris)
	ecliptic := EclipticCoordinates{
		Longitude: pos.Longitude,
		Latitude:  pos.Latitude,
		Distance:  pos.Distance,
	}

	// Convert to equatorial coordinates
	equatorial := eclipticToEquatorial(ecliptic)

	// Convert to horizontal coordinates
	horizontal := equatorialToHorizontal(equatorial, observer, lst)

	// Determine visibility (above horizon)
	isVisible := horizontal.Altitude > 0

	body := CelestialBody{
		ID:               id,
		Name:             name,
		SanskritName:     sanskritName,
		HindiName:        hindiName,
		Type:             bodyType,
		EclipticCoords:   ecliptic,
		EquatorialCoords: &equatorial,
		HorizontalCoords: &horizontal,
		Magnitude:        magnitude,
		Color:            color,
		IsVisible:        isVisible,
		Metadata:         make(map[string]interface{}),
	}

	return body
}

// Coordinate transformation functions

const (
	degToRad       = math.Pi / 180.0
	radToDeg       = 180.0 / math.Pi
	j2000Obliquity = 23.43929111 // Earth's obliquity at J2000 epoch in degrees
)

func eclipticToEquatorial(ecliptic EclipticCoordinates) EquatorialCoordinates {
	// For J2000 epoch (can be improved with precession calculation)
	lambda := ecliptic.Longitude * degToRad
	beta := ecliptic.Latitude * degToRad
	eps := j2000Obliquity * degToRad

	// Right Ascension
	ra := math.Atan2(
		math.Sin(lambda)*math.Cos(eps)-math.Tan(beta)*math.Sin(eps),
		math.Cos(lambda),
	)

	// Declination
	dec := math.Asin(
		math.Sin(beta)*math.Cos(eps) + math.Cos(beta)*math.Sin(eps)*math.Sin(lambda),
	)

	// Normalize RA to 0-360 degrees
	raDeg := ra * radToDeg
	if raDeg < 0 {
		raDeg += 360
	}

	return EquatorialCoordinates{
		RightAscension: raDeg,
		Declination:    dec * radToDeg,
		Distance:       ecliptic.Distance,
	}
}

func equatorialToHorizontal(equatorial EquatorialCoordinates, observer Observer, lst float64) HorizontalCoordinates {
	// Hour angle
	ha := (lst - equatorial.RightAscension) * degToRad

	dec := equatorial.Declination * degToRad
	lat := observer.Latitude * degToRad

	// Altitude
	alt := math.Asin(
		math.Sin(dec)*math.Sin(lat) + math.Cos(dec)*math.Cos(lat)*math.Cos(ha),
	)

	// Azimuth
	az := math.Atan2(
		-math.Cos(dec)*math.Sin(ha),
		math.Sin(dec)*math.Cos(lat)-math.Cos(dec)*math.Sin(lat)*math.Cos(ha),
	)

	// Convert to degrees and normalize azimuth to 0-360
	azDeg := az * radToDeg
	if azDeg < 0 {
		azDeg += 360
	}

	return HorizontalCoordinates{
		Azimuth:  azDeg,
		Altitude: alt * radToDeg,
		Distance: equatorial.Distance,
	}
}

const (
	kmPerAU     = 149597870.7
	metresPerKm = 1000.0
)

// topocentric moves a geocentric position to the observer's place and returns
// its direction there.
func topocentric(geocentric EquatorialCoordinates, observer Observer, lst float64) *HorizontalCoordinates {
	place, _ := astronomy.ObserverVectors(observer.Latitude*degToRad, lst*degToRad, observer.Altitude/metresPerKm)
	sinRA, cosRA := math.Sincos(geocentric.RightAscension * degToRad)
	sinDec, cosDec := math.Sincos(geocentric.Declination * degToRad)
	km := geocentric.Distance * kmPerAU
	x := km*cosDec*cosRA - place[0]
	y := km*cosDec*sinRA - place[1]
	z := km*sinDec - place[2]
	distance := math.Sqrt(x*x + y*y + z*z)
	horizontal := equatorialToHorizontal(EquatorialCoordinates{
		RightAscension: math.Atan2(y, x) * radToDeg,
		Declination:    math.Asin(z/distance) * radToDeg,
		Distance:       distance / kmPerAU,
	}, observer, lst)
	return &horizontal
}

// GetLocalSiderealTime calculates Local Sidereal Time in degrees
func GetLocalSiderealTime(longitude float64, t time.Time) float64 {
	jd := DateToJulianDay(t)
	T := (jd - 2451545.0) / 36525.0

	// Greenwich mean sidereal time at the instant jd. jd already carries the
	// time of day, so the 360.98...*(jd-J2000) term includes the Earth's turn
	// since 0h UT; adding the hour angle again would count it twice.
	gmst := 280.46061837 +
		360.98564736629*(jd-2451545.0) +
		0.000387933*T*T -
		T*T*T/38710000.0

	lst := gmst + longitude

	// Normalize to 0-360
	lst = math.Mod(lst, 360)
	if lst < 0 {
		lst += 360
	}

	return lst
}

// DateToJulianDay converts a date to Julian Day number
func DateToJulianDay(date time.Time) float64 {
	year := date.Year()
	month := int(date.Month())
	day := date.Day()
	hour := date.Hour()
	minute := date.Minute()
	second := date.Second()

	a := (14 - month) / 12
	y := year + 4800 - a
	m := month + 12*a - 3

	jdn := float64(day) + float64((153*m+2)/5) +
		float64(365*y) + float64(y/4) -
		float64(y/100) + float64(y/400) - 32045.0

	// Add time of day
	jdn += (float64(hour)-12.0)/24.0 + float64(minute)/1440.0 + float64(second)/86400.0

	return jdn
}
