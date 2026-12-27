package astronomy

import (
	"math"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/soniakeys/meeus/v3/nutation"
	"github.com/soniakeys/meeus/v3/sidereal"
)

// The bodies that can be eclipsed, and the kinds of eclipse.
const (
	EclipseSun  = "sun"
	EclipseMoon = "moon"

	EclipseTotal   = "total"
	EclipseAnnular = "annular"
	EclipsePartial = "partial"
)

const (
	auKm                = 149597870.7
	earthRadiusKm       = 6378.137
	earthFlatness       = 1 / 298.257223563
	sunRadiusKm         = 696000.0
	eclipseMoonRadiusKm = 0.2725076 * earthRadiusKm
	umbraMoonKm         = 0.272281 * earthRadiusKm // smaller, for the Sun's total or annular shadow
	danjonEnlarged      = 1.01 * earthRadiusKm     // the Earth with its air, as it shades the Moon

	// Mean new Moon of January 2000 and mean month, Meeus chapter 49.
	meanNewMoonJD = 2451550.09766
	synodicMonth  = 29.530588861

	// A Sun or Moon whose centre is this high shows its upper edge: refraction
	// plus its radius.
	horizonDegrees = -0.833

	// No eclipse is possible when the Moon is this far from the ecliptic near a
	// mean new or full Moon.
	eclipseLatitudeLimit = 2.6
)

// GeoPoint is a place on the Earth, in degrees.
type GeoPoint struct {
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

// Eclipse is one eclipse as a whole: for the Sun, from the first to the last
// touch of the Moon's penumbra on the Earth; for the Moon, its time in the umbra.
type Eclipse struct {
	Body   string    `json:"body"`
	Kind   string    `json:"kind"`
	Start  time.Time `json:"start"`
	Middle time.Time `json:"middle"`
	End    time.Time `json:"end"`
	// Deepest is where the Sun's eclipse is deepest. It is nil for the Moon, and
	// when the centre of the Moon's shadow misses the Earth.
	Deepest *GeoPoint `json:"deepest"`

	track eclipseTrack
}

// LocalEclipse is what one place sees of an eclipse while the Sun or Moon is up.
// The times are nil when Visible is false.
type LocalEclipse struct {
	Visible bool `json:"visible"`
	// Fraction is the largest part of the disc's area covered, 0 to 1.
	Fraction float64    `json:"fraction"`
	Start    *time.Time `json:"start,omitempty"`
	// Middle is when the Sun and Moon, or the Moon and the middle of the Earth's
	// shadow, are closest while up. That is the centre of a ring or of totality,
	// or the rise or set when the closest approach is below the horizon.
	Middle *time.Time `json:"middle,omitempty"`
	End    *time.Time `json:"end,omitempty"`

	altitude float64 // of the Sun or Moon at Middle, degrees
}

// EclipseCity is a place offered as somewhere to watch from.
type EclipseCity struct {
	Name string `json:"name"`
	GeoPoint
}

var eclipseCities = []EclipseCity{
	{"Milpitas", GeoPoint{37.43, -121.9}},
	{"New York", GeoPoint{40.71, -74.01}},
	{"Anchorage", GeoPoint{61.22, -149.9}},
	{"Honolulu", GeoPoint{21.31, -157.86}},
	{"Santiago", GeoPoint{-33.45, -70.67}},
	{"Buenos Aires", GeoPoint{-34.6, -58.38}},
	{"Cayenne", GeoPoint{4.92, -52.33}},
	{"London", GeoPoint{51.51, -0.13}},
	{"Madrid", GeoPoint{40.42, -3.7}},
	{"Accra", GeoPoint{5.6, -0.19}},
	{"Luxor", GeoPoint{25.69, 32.64}},
	{"Cape Town", GeoPoint{-33.92, 18.42}},
	{"Hyderabad", GeoPoint{17.39, 78.49}},
	{"Tokyo", GeoPoint{35.68, 139.69}},
	{"Sydney", GeoPoint{-33.87, 151.21}},
	{"Auckland", GeoPoint{-36.85, 174.76}},
}

type vec [3]float64

func (a vec) sub(b vec) vec       { return vec{a[0] - b[0], a[1] - b[1], a[2] - b[2]} }
func (a vec) add(b vec) vec       { return vec{a[0] + b[0], a[1] + b[1], a[2] + b[2]} }
func (a vec) scale(k float64) vec { return vec{a[0] * k, a[1] * k, a[2] * k} }
func (a vec) dot(b vec) float64   { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2] }
func (a vec) norm() float64       { return math.Sqrt(a.dot(a)) }
func (a vec) unit() vec           { return a.scale(1 / a.norm()) }

// sunMoon holds the geocentric Sun and Moon, in km, on the equator of date.
type sunMoon struct{ sun, moon vec }

func equatorial(rightAscension, declination, distance float64) vec {
	sinA, cosA := math.Sincos(rightAscension)
	sinD, cosD := math.Sincos(declination)
	return vec{distance * cosD * cosA, distance * cosD * sinA, distance * sinD}
}

func utcJulianDay(t time.Time) float64 { return float64(t.UnixMilli())/86400000 + 2440587.5 }

func julianDayUTC(jd float64) time.Time {
	return time.UnixMilli(int64(math.Round((jd - 2440587.5) * 86400000))).UTC()
}

// sunMoonAt computes both bodies from the app's ephemeris at a UT Julian day.
func sunMoonAt(jd float64) sunMoon {
	jde := ephemeris.TerrestrialTime(ephemeris.JulianDay(jd))
	tt := float64(jde)
	moon := ephemeris.ApparentMoon(jde)
	longitude, distance := ephemeris.ApparentSun(jde)
	_, dEpsilon := nutation.Nutation(tt)
	sinE, cosE := math.Sincos((nutation.MeanObliquity(tt) + dEpsilon).Rad())
	sinL, cosL := math.Sincos(longitude * DegToRad)
	return sunMoon{
		sun:  vec{cosL, sinL * cosE, sinL * sinE}.scale(distance * auKm),
		moon: equatorial(moon.RightAscension*DegToRad, moon.Declination*DegToRad, moon.Distance),
	}
}

// eclipseTrack holds the bodies every trackStep around one eclipse, so that the
// many places and moments asked about do not each run the full series.
type eclipseTrack struct {
	from  float64
	nodes []sunMoon
}

const (
	trackStep = 10.0 / 1440
	trackHalf = 36 // steps each side of the middle: 6 hours
)

func newEclipseTrack(middle float64) eclipseTrack {
	track := eclipseTrack{from: middle - trackHalf*trackStep, nodes: make([]sunMoon, 2*trackHalf+1)}
	for i := range track.nodes {
		track.nodes[i] = sunMoonAt(track.from + float64(i)*trackStep)
	}
	return track
}

// at interpolates the bodies with a cubic through the four nearest nodes.
func (t eclipseTrack) at(jd float64) sunMoon {
	x := (jd - t.from) / trackStep
	i := min(max(int(x), 1), len(t.nodes)-3)
	u := x - float64(i)
	weights := [4]float64{
		-u * (u - 1) * (u - 2) / 6,
		(u + 1) * (u - 1) * (u - 2) / 2,
		-(u + 1) * u * (u - 2) / 2,
		(u + 1) * u * (u - 1) / 6,
	}
	var out sunMoon
	for k, w := range weights {
		out.sun = out.sun.add(t.nodes[i-1+k].sun.scale(w))
		out.moon = out.moon.add(t.nodes[i-1+k].moon.scale(w))
	}
	return out
}

// shadow describes the shadow that makes the eclipse of body: the Moon's near
// the Earth for the Sun, the Earth's near the Moon for the Moon.
type shadow struct {
	miss     float64 // km from the shadow's axis to the centre of what it falls on
	penumbra float64 // km, the Moon's penumbra at the Earth (Sun eclipses)
	umbra    float64 // km, the umbra's radius; negative past the Moon's cone tip
}

func shadowOf(body string, b sunMoon) shadow {
	if body == EclipseMoon {
		axis := b.sun.scale(-1).unit()
		along := b.moon.dot(axis)
		s := shadow{miss: math.Inf(1)}
		if along > 0 { // the Moon is on the night side
			s.miss = b.moon.sub(axis.scale(along)).norm()
			s.umbra = danjonEnlarged - along*(sunRadiusKm-earthRadiusKm)/b.sun.norm()
		}
		return s
	}
	gap := b.moon.sub(b.sun)
	axis := gap.unit()
	along := -b.moon.dot(axis) // from the Moon to the point nearest the Earth
	s := shadow{miss: math.Inf(1)}
	if along > 0 {
		s.miss = b.moon.add(axis.scale(along)).norm()
		s.penumbra = eclipseMoonRadiusKm + along*(sunRadiusKm+eclipseMoonRadiusKm)/gap.norm()
		s.umbra = umbraMoonKm - along*(sunRadiusKm-umbraMoonKm)/gap.norm()
	}
	return s
}

// outside is positive when the shadow does not reach at all.
func outside(body string, s shadow) float64 {
	if body == EclipseMoon {
		return s.miss - (s.umbra + eclipseMoonRadiusKm)
	}
	return s.miss - (earthRadiusKm + s.penumbra)
}

// minimize returns the x in [a, b] where the single-dipped f is smallest, to
// within a second when x is in days.
func minimize(f func(float64) float64, a, b float64) float64 {
	const golden = 0.6180339887498949
	c, d := b-golden*(b-a), a+golden*(b-a)
	fc, fd := f(c), f(d)
	for b-a > 1.0/86400 {
		if fc < fd {
			b, d, fd = d, c, fc
			c = b - golden*(b-a)
			fc = f(c)
		} else {
			a, c, fc = c, d, fd
			d = a + golden*(b-a)
			fd = f(d)
		}
	}
	return (a + b) / 2
}

// crossing returns where f changes sign between out, where it is positive, and
// in, where it is not.
func crossing(f func(float64) float64, out, in float64) float64 {
	for math.Abs(out-in) > 1.0/86400 {
		mid := (out + in) / 2
		if f(mid) > 0 {
			out = mid
		} else {
			in = mid
		}
	}
	return (out + in) / 2
}

// NextEclipses returns the first count eclipses whose middle is after the given
// time, in order. Penumbral eclipses of the Moon are left out.
func NextEclipses(after time.Time, count int) []Eclipse {
	eclipses := make([]Eclipse, 0, count)
	start := utcJulianDay(after)
	month := math.Floor((start-meanNewMoonJD)/synodicMonth) - 1
	// Each half month is one new or full Moon. There are at least two eclipses of
	// the Sun a year, so 13 months for each wanted eclipse is far more than enough.
	for i := 0; len(eclipses) < count && i < 26*(count+1); i++ {
		seed := meanNewMoonJD + (month+float64(i)/2)*synodicMonth
		body := EclipseSun
		if i%2 == 1 {
			body = EclipseMoon
		}
		if e, ok := eclipseNear(body, seed); ok && e.Middle.After(after) {
			eclipses = append(eclipses, e)
		}
	}
	return eclipses
}

// eclipseNear checks the new or full Moon near the mean one at seed.
func eclipseNear(body string, seed float64) (Eclipse, bool) {
	moon := ephemeris.ApparentMoon(ephemeris.TerrestrialTime(ephemeris.JulianDay(seed)))
	if math.Abs(moon.Latitude) > eclipseLatitudeLimit {
		return Eclipse{}, false
	}

	middle := minimize(func(jd float64) float64 { return shadowOf(body, sunMoonAt(jd)).miss }, seed-1, seed+1)
	track := newEclipseTrack(middle)
	out := func(jd float64) float64 { return outside(body, shadowOf(body, track.at(jd))) }
	if out(middle) >= 0 {
		return Eclipse{}, false
	}

	const reach = 5.0 / 24
	e := Eclipse{
		Body:   body,
		Start:  julianDayUTC(crossing(out, middle-reach, middle)),
		Middle: julianDayUTC(middle),
		End:    julianDayUTC(crossing(out, middle+reach, middle)),
		track:  track,
	}

	b := track.at(middle)
	s := shadowOf(body, b)
	if body == EclipseMoon {
		e.Kind = EclipsePartial
		if s.miss+eclipseMoonRadiusKm <= s.umbra {
			e.Kind = EclipseTotal
		}
		return e, true
	}

	e.Deepest = deepestPoint(b, middle)
	e.Kind = EclipsePartial
	if s.miss < earthRadiusKm+math.Abs(s.umbra) {
		// The ground is nearer the Moon than the Earth's centre is, so the umbra
		// there is wider than s.umbra.
		depth := math.Sqrt(math.Max(0, earthRadiusKm*earthRadiusKm-s.miss*s.miss))
		gap := b.moon.sub(b.sun).norm()
		if s.umbra+depth*(sunRadiusKm-umbraMoonKm)/gap > 0 {
			e.Kind = EclipseTotal
		} else {
			e.Kind = EclipseAnnular
		}
	}
	return e, true
}

// deepestPoint is where the shadow's axis first meets the flattened Earth.
func deepestPoint(b sunMoon, jd float64) *GeoPoint {
	// Stretching the polar axis turns the Earth into a sphere.
	const stretch = 1 / (1 - earthFlatness)
	moon := vec{b.moon[0], b.moon[1], b.moon[2] * stretch}
	sun := vec{b.sun[0], b.sun[1], b.sun[2] * stretch}
	axis := moon.sub(sun).unit()
	along := -moon.dot(axis)
	nearest := moon.add(axis.scale(along))
	depth := earthRadiusKm*earthRadiusKm - nearest.dot(nearest)
	if depth < 0 {
		return nil
	}
	p := nearest.sub(axis.scale(math.Sqrt(depth)))
	latitude := math.Atan(math.Tan(math.Asin(p[2]/earthRadiusKm)) * stretch)
	longitude := math.Atan2(p[1], p[0]) - greenwichSidereal(jd)
	return &GeoPoint{
		Latitude:  latitude * RadToDeg,
		Longitude: math.Remainder(longitude*RadToDeg, 360),
	}
}

// greenwichSidereal is the apparent sidereal time at Greenwich in radians.
func greenwichSidereal(jd float64) float64 {
	return sidereal.Apparent(jd).Sec() / 86400 * 2 * math.Pi
}

// observerAt returns the place's position in km and its zenith, on the equator of date.
func observerAt(place GeoPoint, jd float64) (position, zenith vec) {
	angle := greenwichSidereal(jd) + place.Longitude*DegToRad
	p, z := ObserverVectors(place.Latitude*DegToRad, angle, 0)
	return p, z
}

// ObserverVectors returns a place's position in km from the Earth's centre and
// its zenith, on the equator of date, for the WGS84 Earth. latitude and
// siderealAngle (the local sidereal time) are in radians, height is in km.
func ObserverVectors(latitude, siderealAngle, height float64) (position, zenith [3]float64) {
	sinLat, cosLat := math.Sincos(latitude)
	const e2 = earthFlatness * (2 - earthFlatness)
	n := earthRadiusKm / math.Sqrt(1-e2*sinLat*sinLat)
	sinA, cosA := math.Sincos(siderealAngle)
	position = vec{(n + height) * cosLat * cosA, (n + height) * cosLat * sinA, (n*(1-e2) + height) * sinLat}
	zenith = vec{cosLat * cosA, cosLat * sinA, sinLat}
	return position, zenith
}

// covered is the part of the area of a disc of radius a that a disc of radius b
// hides when their centres are s apart.
func covered(s, a, b float64) float64 {
	switch {
	case s >= a+b:
		return 0
	case s <= math.Abs(b-a):
		return math.Min(1, b*b/(a*a))
	}
	p := math.Acos((s*s + a*a - b*b) / (2 * s * a))
	q := math.Acos((s*s + b*b - a*a) / (2 * s * b))
	return (a*a*(p-math.Sin(2*p)/2) + b*b*(q-math.Sin(2*q)/2)) / (math.Pi * a * a)
}

// view is the eclipse as one place has it at one moment.
type view struct {
	apart    float64 // positive when the discs, or Moon and umbra, do not touch
	fraction float64
	altitude float64 // of the eclipsed body, degrees
}

func (e Eclipse) viewFrom(place GeoPoint, jd float64) view {
	b := e.track.at(jd)
	position, zenith := observerAt(place, jd)
	altitude := func(v vec) float64 { return math.Asin(v.unit().dot(zenith)) * RadToDeg }
	if e.Body == EclipseMoon {
		s := shadowOf(e.Body, b)
		return view{
			apart:    outside(e.Body, s),
			fraction: covered(s.miss, eclipseMoonRadiusKm, s.umbra),
			altitude: altitude(b.moon.sub(position)),
		}
	}
	sun, moon := b.sun.sub(position), b.moon.sub(position)
	sunSize := math.Asin(sunRadiusKm / sun.norm())
	moonSize := math.Asin(eclipseMoonRadiusKm / moon.norm())
	separation := math.Acos(math.Min(1, sun.unit().dot(moon.unit())))
	return view{
		apart:    separation - sunSize - moonSize,
		fraction: covered(separation, sunSize, moonSize),
		altitude: altitude(sun),
	}
}

// Local returns what a place sees of the eclipse. e must come from NextEclipses.
func (e Eclipse) Local(place GeoPoint) LocalEclipse {
	from, to := utcJulianDay(e.Start), utcJulianDay(e.End)
	apart := func(jd float64) float64 { return e.viewFrom(place, jd).apart }
	closest := minimize(apart, from, to)
	if apart(closest) >= 0 {
		return LocalEclipse{}
	}
	const margin = 0.5 / 24
	first := crossing(apart, from-margin, closest)
	last := crossing(apart, to+margin, closest)

	// below is positive while the Sun or Moon is up, for crossing to find its
	// rise or set.
	below := func(jd float64) float64 { return e.viewFrom(place, jd).altitude - horizonDegrees }
	var out LocalEclipse
	var start, middle, end, nearest float64
	consider := func(jd float64) {
		v := e.viewFrom(place, jd)
		// Not the largest fraction: it is flat through a ring or totality.
		if !out.Visible || v.apart < nearest {
			middle, nearest, out.altitude = jd, v.apart, v.altitude
		}
		out.Fraction = math.Max(out.Fraction, v.fraction)
		if !out.Visible || jd < start {
			start = jd
		}
		if !out.Visible || jd > end {
			end = jd
		}
		out.Visible = true
	}
	if below(closest) > 0 {
		consider(closest)
	}
	const step = 1.0 / 1440
	previous, wasUp := first, below(first) > 0
	if wasUp {
		consider(first)
	}
	for previous < last {
		jd := math.Min(previous+step, last)
		up := below(jd) > 0
		switch {
		case up && !wasUp:
			consider(crossing(below, jd, previous))
		case !up && wasUp:
			consider(crossing(below, previous, jd))
		}
		if up {
			consider(jd)
		}
		previous, wasUp = jd, up
	}
	if !out.Visible {
		return LocalEclipse{}
	}
	s, m, n := julianDayUTC(start), julianDayUTC(middle), julianDayUTC(end)
	out.Start, out.Middle, out.End = &s, &m, &n
	return out
}

// BestPlace returns the listed city that sees the most of the eclipse, and among
// equals the one with the Sun or Moon highest. It is nil when none sees it.
func (e Eclipse) BestPlace() *EclipseCity {
	var best *EclipseCity
	var bestView LocalEclipse
	for _, city := range eclipseCities {
		local := e.Local(city.GeoPoint)
		if !local.Visible {
			continue
		}
		better := local.Fraction > bestView.Fraction+0.001 ||
			local.Fraction > bestView.Fraction-0.001 && local.altitude > bestView.altitude
		if best == nil || better {
			best, bestView = &city, local
		}
	}
	return best
}
