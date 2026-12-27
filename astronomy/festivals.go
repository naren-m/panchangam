package astronomy

import (
	"context"
	"fmt"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/naren-m/panchangam/observability"
	"github.com/soniakeys/meeus/v3/base"
	"github.com/soniakeys/meeus/v3/solar"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/trace"
)

// Festival represents a Hindu festival with its details
type Festival struct {
	Name         string    `json:"name"`
	Date         time.Time `json:"date"`
	Type         string    `json:"type"` // "major", "minor", "regional"
	Significance string    `json:"significance"`
	Observances  []string  `json:"observances"`
}

// decidingMoment returns the instant of one panchangam day at which a festival's
// tithi must be in force. day holds that day's sunrise and sunset; next is the
// following day's sun times.
type decidingMoment func(day, next *SunTimes) time.Time

// daylight is the instant that lies fraction of the way from sunrise to sunset.
func daylight(fraction float64) decidingMoment {
	return func(day, _ *SunTimes) time.Time {
		return day.Sunrise.Add(time.Duration(fraction * float64(day.Sunset.Sub(day.Sunrise))))
	}
}

// night is the instant that lies fraction of the way from sunset to the next sunrise.
func night(fraction float64) decidingMoment {
	return func(day, next *SunTimes) time.Time {
		return day.Sunset.Add(time.Duration(fraction * float64(next.Sunrise.Sub(day.Sunset))))
	}
}

var atSunrise = daylight(0)

// festivalRule places a tithi festival in the Amanta lunar calendar.
type festivalRule struct {
	name        string
	month       string // Amanta month, never adhika; empty matches every month, adhika included
	tithi       int    // 1-30
	at          decidingMoment
	dayAfter    bool // the festival is the day after the day that the rule picks
	description string
	what, how   string // plain-language lines for the day view; how restates this rule
}

// festivalTable lists the named festivals. Diwali is not here: see diwaliForDate.
//
// Published calendars do not always agree. Holi 2026 is 3 March in some and
// 4 March in others. Akshaya Tritiya 2026 is 19 April in most and 20 April in
// some; the sunrise rule below gives 20 April at Hyderabad. Hanuman Jayanti is
// kept on other days in some regions; the row below is the Chaitra Purnima one.
// Bhai Dooj 2026 is 11 November in Drik Panchang. Its tithi begins at about 14:00
// on 10 November, so the deciding moment is the start of the afternoon.
var festivalTable = []festivalRule{
	{name: "Vasant Panchami", month: "Magha", tithi: 5, at: daylight(1.0 / 6),
		description: "Spring festival of Saraswati: the day Magha Shukla 5 is in force in the middle of the first third of daylight.",
		what:        "By custom, a spring festival that honors Saraswati, goddess of learning.",
		how:         "It is the day when the 5th day of the waxing Moon of Magha is in force in the morning."},
	{name: "Maha Shivaratri", month: "Magha", tithi: 29, at: night(0.5),
		description: "The great night of Shiva: the day Magha Krishna 14 is in force in the middle of the night.",
		what:        "By custom, the great night of Shiva, when many people stay awake.",
		how:         "It is the day when the 14th day of the waning Moon of Magha is in force in the middle of the night. Here a month runs from new Moon to new Moon."},
	{name: "Holi", month: "Phalguna", tithi: 15, at: night(0.1), dayAfter: true,
		description: "Festival of colours: the day after Phalguna Purnima is in force in the middle of the first fifth of the night.",
		what:        "The spring festival of colors.",
		how:         "It is the day after the evening when the Moon of Phalguna is full."},
	{name: "Ugadi", month: "Chaitra", tithi: 1, at: atSunrise,
		description: "Lunar new year: the day Chaitra Shukla 1 is in force at sunrise.",
		what:        "By custom, the first day of the new lunar year in several parts of India.",
		how:         "It is the day when the 1st day of the waxing Moon of Chaitra is in force at sunrise."},
	{name: "Rama Navami", month: "Chaitra", tithi: 9, at: daylight(0.5),
		description: "Birth of Rama: the day Chaitra Shukla 9 is in force in the middle of daylight.",
		what:        "By custom, the day that celebrates the birth of Rama.",
		how:         "It is the day when the 9th day of the waxing Moon of Chaitra is in force at midday."},
	{name: "Hanuman Jayanti", month: "Chaitra", tithi: 15, at: atSunrise,
		description: "Birth of Hanuman: the day Chaitra Purnima is in force at sunrise.",
		what:        "By custom, the day that celebrates the birth of Hanuman.",
		how:         "It is the day when the Moon of Chaitra is full at sunrise."},
	{name: "Akshaya Tritiya", month: "Vaishakha", tithi: 3, at: atSunrise,
		description: "A day of lasting good fortune: the day Vaishakha Shukla 3 is in force at sunrise.",
		what:        "By custom, a day to start things and give gifts, in the hope that the good lasts.",
		how:         "It is the day when the 3rd day of the waxing Moon of Vaishakha is in force at sunrise."},
	{name: "Guru Purnima", month: "Ashadha", tithi: 15, at: atSunrise,
		description: "Day in honour of teachers: the day Ashadha Purnima is in force at sunrise.",
		what:        "By custom, a day to honor teachers.",
		how:         "It is the day when the Moon of Ashadha is full at sunrise."},
	{name: "Raksha Bandhan", month: "Shravana", tithi: 15, at: atSunrise,
		description: "Festival of the bond between brothers and sisters: the day Shravana Purnima is in force at sunrise.",
		what:        "By custom, sisters tie a thread on the wrists of their brothers.",
		how:         "It is the day when the Moon of Shravana is full at sunrise."},
	{name: "Krishna Janmashtami", month: "Shravana", tithi: 23, at: atSunrise,
		description: "Birth of Krishna: the day Shravana Krishna 8 is in force at sunrise.",
		what:        "By custom, the day that celebrates the birth of Krishna.",
		how:         "It is the day when the 8th day of the waning Moon of Shravana is in force at sunrise. Here a month runs from new Moon to new Moon."},
	{name: "Ganesh Chaturthi", month: "Bhadrapada", tithi: 4, at: daylight(0.5),
		description: "Birth of Ganesha: the day Bhadrapada Shukla 4 is in force in the middle of daylight.",
		what:        "By custom, the day that celebrates the birth of Ganesha.",
		how:         "It is the day when the 4th day of the waxing Moon of Bhadrapada is in force at midday."},
	{name: "Navaratri begins", month: "Ashwin", tithi: 1, at: atSunrise,
		description: "First of the nine nights of the Goddess: the day Ashwin Shukla 1 is in force at sunrise.",
		what:        "By custom, the first of nine nights that honor the Goddess.",
		how:         "It is the day when the 1st day of the waxing Moon of Ashwin is in force at sunrise."},
	{name: "Durga Ashtami", month: "Ashwin", tithi: 8, at: atSunrise,
		description: "Eighth day of Navaratri: the day Ashwin Shukla 8 is in force at sunrise.",
		what:        "By custom, a main day of Durga worship in the nine nights.",
		how:         "It is the day when the 8th day of the waxing Moon of Ashwin is in force at sunrise."},
	{name: "Dussehra", month: "Ashwin", tithi: 10, at: daylight(0.7),
		description: "Victory of Rama and of Durga: the day Ashwin Shukla 10 is in force in the middle of the fourth fifth of daylight.",
		what:        "By custom, a day that celebrates the victory of Rama and of Durga.",
		how:         "It is the day when the 10th day of the waxing Moon of Ashwin is in force in the afternoon."},
	{name: "Dhanteras", month: "Ashwin", tithi: 28, at: night(0.1),
		description: "Day of wealth before Diwali: the day Ashwin Krishna 13 is in force in the middle of the first fifth of the night.",
		what:        "By custom, a day before Diwali to buy metal goods and honor Lakshmi.",
		how:         "It is the day when the 13th day of the waning Moon of Ashwin is in force in the evening. Here a month runs from new Moon to new Moon."},
	{name: "Govardhan Puja", month: "Kartik", tithi: 1, at: atSunrise,
		description: "Worship of Govardhan hill: the day Kartik Shukla 1 is in force at sunrise.",
		what:        "By custom, a day after Diwali that recalls Krishna lifting Govardhan hill.",
		how:         "It is the day when the 1st day of the waxing Moon of Kartik is in force at sunrise."},
	{name: "Bhai Dooj", month: "Kartik", tithi: 2, at: daylight(0.6),
		description: "Festival of brothers and sisters after Diwali: the day Kartik Shukla 2 is in force at the start of the fourth fifth of daylight.",
		what:        "By custom, sisters mark the foreheads of their brothers and pray for them.",
		how:         "It is the day when the 2nd day of the waxing Moon of Kartik is in force in the afternoon."},
}

// FestivalInfo says what a main festival is and how its day is found.
type FestivalInfo struct {
	Name, What, How string
}

// untabledFestivalInfo covers the main festivals that have no festivalTable row.
// See diwaliForDate and isMakaraSankranti.
var untabledFestivalInfo = []FestivalInfo{
	{Name: "Diwali",
		What: "By custom, the festival of lights, with lamps and the worship of Lakshmi.",
		How:  "It is the evening when the new Moon day of Ashwin is in force at sunset. If that day falls between two sunsets, it is the day on which it ends. Here a month runs from new Moon to new Moon."},
	{Name: "Makara Sankranti",
		What: "By custom, a harvest festival that marks the move of the Sun into Makara.",
		How:  "It is the day of the first sunset after the Sun enters the sign Makara, as measured against the stars."},
}

// GetFestivalInfo returns the two lines for each main festival in names, in the
// order of names. Other observances have no lines and are left out.
func GetFestivalInfo(names []string) []FestivalInfo {
	known := append([]FestivalInfo(nil), untabledFestivalInfo...)
	for _, rule := range festivalTable {
		known = append(known, FestivalInfo{Name: rule.name, What: rule.what, How: rule.how})
	}
	var out []FestivalInfo
	for _, name := range names {
		for _, info := range known {
			if info.Name == name {
				out = append(out, info)
			}
		}
	}
	return out
}

// festivalDays answers which panchangam day a rule picks, for days near date.
// Offsets count days from date.
type festivalDays struct {
	ctx      context.Context
	months   *LunarMonthCalculator
	manager  *ephemeris.Manager
	location Location
	date     time.Time
	sun      map[int]*SunTimes
}

func (fc *FestivalCalendar) daysAround(ctx context.Context, date time.Time, location Location) *festivalDays {
	return &festivalDays{ctx: ctx, months: fc.lunarMonths, manager: fc.lunarMonths.ephemerisManager,
		location: location, date: date, sun: make(map[int]*SunTimes)}
}

func (d *festivalDays) sunTimes(offset int) (*SunTimes, error) {
	if sun, ok := d.sun[offset]; ok {
		return sun, nil
	}
	sun, err := CalculateSunTimesWithContext(d.ctx, d.location, d.date.AddDate(0, 0, offset))
	if err != nil {
		return nil, fmt.Errorf("failed to calculate sun times for festivals: %w", err)
	}
	d.sun[offset] = sun
	return sun, nil
}

func (d *festivalDays) tithiAt(t time.Time) (int, error) {
	idx, err := tithiSpec.indexAt(d.ctx, d.manager, t)
	return idx + 1, err
}

// monthAt returns the lunar month at t and whether the rule accepts it.
func (d *festivalDays) monthAt(t time.Time, rule festivalRule) (*LunarMonth, bool, error) {
	month, err := d.months.LunarMonthAt(d.ctx, t)
	if err != nil {
		return nil, false, err
	}
	return month, rule.month == "" || (month.Name == rule.month && !month.IsAdhika), nil
}

// matches reports whether the rule's tithi and month are in force at the deciding moment.
func (d *festivalDays) matches(offset int, rule festivalRule) (*LunarMonth, bool, error) {
	day, err := d.sunTimes(offset)
	if err != nil {
		return nil, false, err
	}
	next, err := d.sunTimes(offset + 1)
	if err != nil {
		return nil, false, err
	}
	moment := rule.at(day, next)
	tithi, err := d.tithiAt(moment)
	if err != nil || tithi != rule.tithi {
		return nil, false, err
	}
	return d.monthAt(moment, rule)
}

// picks reports whether the rule falls on the panchangam day at offset. It is the
// first day whose deciding moment matches. When no day matches, it is the day
// (sunrise to sunrise) in which the tithi begins.
func (d *festivalDays) picks(offset int, rule festivalRule) (*LunarMonth, bool, error) {
	day, err := d.sunTimes(offset)
	if err != nil {
		return nil, false, err
	}
	next, err := d.sunTimes(offset + 1)
	if err != nil {
		return nil, false, err
	}
	first, err := d.tithiAt(day.Sunrise)
	if err != nil {
		return nil, false, err
	}
	last, err := d.tithiAt(next.Sunrise)
	if err != nil {
		return nil, false, err
	}
	// The tithi must be in force at some time in this day.
	if (rule.tithi-first+30)%30 > (last-first+30)%30 {
		return nil, false, nil
	}

	month, ok, err := d.matches(offset, rule)
	if err != nil {
		return nil, false, err
	}
	if ok {
		_, earlier, err := d.matches(offset-1, rule)
		return month, !earlier, err
	}
	if rule.tithi == first { // began before this day
		return nil, false, nil
	}
	if _, later, err := d.matches(offset+1, rule); err != nil || later {
		return nil, false, err
	}
	// An instant in the same lunar month as the tithi: Amavasya ends its month,
	// so look before it; every other tithi shares its month with the next sunrise.
	inMonth := next.Sunrise
	if rule.tithi == 30 {
		inMonth = day.Sunrise
	}
	return d.monthAt(inMonth, rule)
}

// tableFestivals returns the festivalTable rows and Makara Sankranti that fall on date.
func (fc *FestivalCalendar) tableFestivals(days *festivalDays) ([]Festival, error) {
	var festivals []Festival
	for _, rule := range festivalTable {
		offset := 0
		if rule.dayAfter {
			offset = -1
		}
		_, ok, err := days.picks(offset, rule)
		if err != nil {
			return nil, err
		}
		if ok {
			festivals = append(festivals, Festival{Name: rule.name, Date: days.date, Type: "major", Significance: rule.description})
		}
	}

	sankranti, err := days.isMakaraSankranti()
	if err != nil {
		return nil, err
	}
	if sankranti {
		festivals = append(festivals, Festival{
			Name:         "Makara Sankranti",
			Date:         days.date,
			Type:         "major",
			Significance: "Harvest festival: the day the Sun enters sidereal Makara, or the next day when that is after sunset.",
		})
	}
	return festivals, nil
}

// isMakaraSankranti reports whether date's sunset is the first one after the Sun
// enters sidereal Makara (Lahiri).
func (d *festivalDays) isMakaraSankranti() (bool, error) {
	if d.date.Month() != time.January {
		return false, nil
	}
	var past [2]bool
	for i, offset := range []int{-1, 0} {
		sun, err := d.sunTimes(offset)
		if err != nil {
			return false, err
		}
		positions, err := d.manager.GetPlanetaryPositions(d.ctx, ephemeris.TimeToJulianDay(sun.Sunset.Add(terrestrialTimeOffset)))
		if err != nil {
			return false, fmt.Errorf("failed to get planetary positions: %w", err)
		}
		past[i] = signedDelta(SiderealLongitude(positions.Sun.Longitude, sun.Sunset), 270) >= 0
	}
	return !past[0] && past[1], nil
}

// FestivalCalendar contains festival detection logic
type FestivalCalendar struct {
	// Fixed date festivals (Gregorian calendar based)
	fixedFestivals map[string]Festival
	// Lunar festivals (based on Tithi)
	lunarFestivals map[int][]Festival
	// Lunar month and tithi-at-sunset calculators; nil when no ephemeris is configured,
	// in which case lunar festivals keep their base names.
	lunarMonths *LunarMonthCalculator
	tithis      *TithiCalculator
}

// NewFestivalCalendar creates a new festival calendar without an ephemeris.
// Lunar festivals then carry only their base names; use NewFestivalCalendarWithEphemeris
// for lunar-month names and Diwali.
func NewFestivalCalendar() *FestivalCalendar {
	fc := &FestivalCalendar{
		fixedFestivals: make(map[string]Festival),
		lunarFestivals: make(map[int][]Festival),
	}

	fc.initializeFixedFestivals()
	fc.initializeLunarFestivals()

	return fc
}

// NewFestivalCalendarWithEphemeris creates a festival calendar that names lunar festivals
// by Amanta lunar month and places Diwali by the tithi at sunset.
func NewFestivalCalendarWithEphemeris(manager *ephemeris.Manager) *FestivalCalendar {
	fc := NewFestivalCalendar()
	if manager != nil {
		fc.lunarMonths = NewLunarMonthCalculator(manager)
		fc.tithis = NewTithiCalculator(manager)
	}
	return fc
}

// initializeFixedFestivals sets up Gregorian calendar-based festivals
func (fc *FestivalCalendar) initializeFixedFestivals() {
	// Major fixed festivals
	fc.fixedFestivals["01-26"] = Festival{
		Name:         "Republic Day",
		Type:         "national",
		Significance: "India's Constitution came into effect",
		Observances:  []string{"Flag hoisting", "Parades", "Cultural programs"},
	}

	fc.fixedFestivals["08-15"] = Festival{
		Name:         "Independence Day",
		Type:         "national",
		Significance: "India's independence from British rule",
		Observances:  []string{"Flag hoisting", "Patriotic ceremonies"},
	}

	fc.fixedFestivals["10-02"] = Festival{
		Name:         "Gandhi Jayanti",
		Type:         "national",
		Significance: "Birthday of Mahatma Gandhi",
		Observances:  []string{"Prayer meetings", "Spinning wheel ceremonies"},
	}
}

// initializeLunarFestivals sets up Tithi-based festivals
func (fc *FestivalCalendar) initializeLunarFestivals() {
	// Ekadashi (11th lunar day of each paksha) - occurs twice per month
	ekadashi := Festival{
		Name:         "Ekadashi",
		Type:         "major",
		Significance: "Sacred to Lord Vishnu, fasting day",
		Observances:  []string{"Fasting", "Prayer", "Meditation", "Charity"},
	}
	// Shukla Ekadashi is tithi 11, Krishna Ekadashi is tithi 26.
	fc.lunarFestivals[11] = append(fc.lunarFestivals[11], ekadashi)
	fc.lunarFestivals[26] = append(fc.lunarFestivals[26], ekadashi)

	// Amavasya (New Moon - 30th Tithi)
	amavasya := Festival{
		Name:         "Amavasya",
		Type:         "minor",
		Significance: "New moon day, ancestor worship",
		Observances:  []string{"Ancestral prayers", "Charity", "Meditation"},
	}
	fc.lunarFestivals[30] = append(fc.lunarFestivals[30], amavasya)

	// Purnima (Full Moon - 15th Tithi)
	purnima := Festival{
		Name:         "Purnima",
		Type:         "minor",
		Significance: "Full moon day, auspicious for prayers",
		Observances:  []string{"Prayers", "Meditation", "Charity", "Fasting"},
	}
	fc.lunarFestivals[15] = append(fc.lunarFestivals[15], purnima)

	// Chaturthi (4th Tithi) - Ganesh Chaturthi varies by month
	chaturthi := Festival{
		Name:         "Chaturthi",
		Type:         "minor",
		Significance: "Sacred to Lord Ganesha",
		Observances:  []string{"Ganesha prayers", "Offerings", "Modak preparation"},
	}
	fc.lunarFestivals[4] = append(fc.lunarFestivals[4], chaturthi)

	// Navami (9th Tithi) - Sacred to Devi
	navami := Festival{
		Name:         "Navami",
		Type:         "minor",
		Significance: "Sacred to Divine Mother",
		Observances:  []string{"Devi prayers", "Fasting", "Scripture reading"},
	}
	fc.lunarFestivals[9] = append(fc.lunarFestivals[9], navami)
}

// GetFestivalsForDate returns festivals for a specific date. tithiNumber is the tithi at
// sunrise (1-30). location is used for the sunrise and sunset times that decide the
// festival days.
func (fc *FestivalCalendar) GetFestivalsForDate(ctx context.Context, date time.Time, location Location, tithiNumber int) ([]Festival, error) {
	observer := observability.Observer()
	ctx, span := observer.CreateSpan(ctx, "GetFestivalsForDate")
	defer span.End()

	span.SetAttributes(
		attribute.String("date", date.Format("2006-01-02")),
		attribute.Int("tithi_number", tithiNumber),
	)

	var festivals []Festival

	// Check fixed festivals (Gregorian calendar)
	monthDay := date.Format("01-02")
	if festival, exists := fc.fixedFestivals[monthDay]; exists {
		festival.Date = date
		festivals = append(festivals, festival)
		span.AddEvent("Fixed festival found", trace.WithAttributes(
			attribute.String("festival_name", festival.Name),
			attribute.String("festival_type", festival.Type),
		))
	}

	lunar, err := fc.lunarFestivalsForDate(ctx, date, location, tithiNumber)
	if err != nil {
		span.RecordError(err)
		return nil, err
	}
	festivals = append(festivals, lunar...)

	diwali, err := fc.diwaliForDate(ctx, date, location)
	if err != nil {
		span.RecordError(err)
		return nil, err
	}
	festivals = append(festivals, diwali...)

	// Add seasonal festivals based on month
	seasonalFestivals := fc.getSeasonalFestivals(date)
	festivals = append(festivals, seasonalFestivals...)

	span.SetAttributes(
		attribute.Int("total_festivals", len(festivals)),
	)

	return festivals, nil
}

// lunarFestivalsForDate returns the tithi festivals. With an ephemeris, the named
// festivals, Purnima, Amavasya and Ekadashi follow the rules of festivalDays.picks.
// Without one, and for the other tithis, tithiNumber (at sunrise) decides.
func (fc *FestivalCalendar) lunarFestivalsForDate(ctx context.Context, date time.Time, location Location, tithiNumber int) ([]Festival, error) {
	var festivals []Festival
	add := func(tithi int, month *LunarMonth) {
		for _, festival := range fc.lunarFestivals[tithi] {
			festival.Date = date
			festival.Name = lunarFestivalName(festival.Name, month, tithi)
			festivals = append(festivals, festival)

			trace.SpanFromContext(ctx).AddEvent("Lunar festival found", trace.WithAttributes(
				attribute.String("festival_name", festival.Name),
				attribute.String("festival_type", festival.Type),
				attribute.Int("tithi", tithi),
			))
		}
	}
	if fc.lunarMonths == nil {
		add(tithiNumber, nil)
		return festivals, nil
	}

	days := fc.daysAround(ctx, date, location)
	named, err := fc.tableFestivals(days)
	if err != nil {
		return nil, err
	}
	festivals = named

	ruled := map[int]bool{11: true, 15: true, 26: true, 30: true}
	for _, tithi := range []int{11, 15, 26, 30} {
		month, ok, err := days.picks(0, festivalRule{tithi: tithi, at: atSunrise})
		if err != nil {
			return nil, err
		}
		if ok {
			add(tithi, month)
		}
	}

	if !ruled[tithiNumber] && len(fc.lunarFestivals[tithiNumber]) > 0 {
		sun, err := days.sunTimes(0)
		if err != nil {
			return nil, err
		}
		month, err := fc.lunarMonths.LunarMonthAt(ctx, sun.Sunrise)
		if err != nil {
			return nil, err
		}
		add(tithiNumber, month)
	}
	return festivals, nil
}

// diwaliForDate returns Diwali (Lakshmi Puja) when tithi 30 of Ashwin (Amanta) is in
// force at sunset on date, which is the rule for the civil day of Diwali.
func (fc *FestivalCalendar) diwaliForDate(ctx context.Context, date time.Time, location Location) ([]Festival, error) {
	if fc.lunarMonths == nil || fc.tithis == nil {
		return nil, nil
	}
	sun, err := CalculateSunTimesWithContext(ctx, location, date)
	if err != nil {
		return nil, fmt.Errorf("failed to calculate sunset for Diwali: %w", err)
	}
	tithi, err := fc.tithis.GetTithiForTimeWithCalendarSystem(ctx, sun.Sunset, "Purnimanta")
	if err != nil {
		return nil, err
	}
	if tithi.Number != 30 && tithi.Number != 1 {
		return nil, nil
	}
	prevSun, err := CalculateSunTimesWithContext(ctx, location, date.AddDate(0, 0, -1))
	if err != nil {
		return nil, fmt.Errorf("failed to calculate previous sunset for Diwali: %w", err)
	}
	prevTithi, err := fc.tithis.GetTithiForTimeWithCalendarSystem(ctx, prevSun.Sunset, "Purnimanta")
	if err != nil {
		return nil, err
	}
	// monthAt is an instant inside the Amavasya's own lunar month.
	var monthAt time.Time
	switch {
	case tithi.Number == 30 && prevTithi.Number != 30:
		// Amavasya can cover two sunsets in a row; the first evening wins.
		monthAt = sun.Sunset
	case tithi.Number == 1 && prevTithi.Number == 29:
		// Amavasya began after the previous sunset and ended before this one, so no
		// sunset saw it. Use the day it ends on. At this sunset the month is already
		// the next one, so take the month from the previous sunset.
		monthAt = prevSun.Sunset
	default:
		return nil, nil
	}
	month, err := fc.lunarMonths.LunarMonthAt(ctx, monthAt)
	if err != nil {
		return nil, err
	}
	if month.Name != "Ashwin" || month.IsAdhika {
		return nil, nil
	}
	return []Festival{{
		Name:         "Diwali",
		Date:         date,
		Type:         "major",
		Significance: "Festival of lights: the evening on which Ashwin Amavasya is in force at sunset.",
	}}, nil
}

// ekadashiNames holds the Amanta (Shukla, Krishna) Ekadashi names for each lunar month.
var ekadashiNames = map[string][2]string{
	"Chaitra":      {"Kamada", "Varuthini"},
	"Vaishakha":    {"Mohini", "Apara"},
	"Jyeshtha":     {"Nirjala", "Yogini"},
	"Ashadha":      {"Devshayani", "Kamika"},
	"Shravana":     {"Putrada", "Aja"},
	"Bhadrapada":   {"Parsva", "Indira"},
	"Ashwin":       {"Papankusha", "Rama"},
	"Kartik":       {"Devutthana", "Utpanna"},
	"Margashirsha": {"Mokshada", "Saphala"},
	"Pausha":       {"Putrada", "Shattila"},
	"Magha":        {"Jaya", "Vijaya"},
	"Phalguna":     {"Amalaki", "Papamochani"},
}

// lunarFestivalName names a tithi festival from its Amanta lunar month. A nil month
// (no ephemeris configured) keeps the base name.
func lunarFestivalName(baseName string, month *LunarMonth, tithiNumber int) string {
	if month == nil {
		return baseName
	}
	switch baseName {
	case "Ekadashi":
		idx := 0
		paksha := "Shukla"
		if tithiNumber == 26 {
			idx, paksha = 1, "Krishna"
		}
		if month.IsAdhika {
			return fmt.Sprintf("Adhika %s %s Ekadashi", month.Name, paksha)
		}
		if names, ok := ekadashiNames[month.Name]; ok {
			return fmt.Sprintf("%s %s Ekadashi", month.Name, names[idx])
		}
	case "Purnima", "Amavasya":
		return month.DisplayName() + " " + baseName
	}
	return baseName
}

// seasonalEvents are the solstices and equinoxes by the Sun's tropical longitude.
var seasonalEvents = []struct {
	longitude float64
	festival  Festival
}{
	{0, Festival{Name: "Spring Equinox", Significance: "Beginning of spring season",
		Observances: []string{"Nature worship", "Spring cleaning", "New plantings"}}},
	{90, Festival{Name: "Summer Solstice", Significance: "Longest day of the year",
		Observances: []string{"Sun worship", "Early morning prayers"}}},
	{180, Festival{Name: "Autumn Equinox", Significance: "Beginning of autumn season",
		Observances: []string{"Harvest celebrations", "Ancestor worship"}}},
	{270, Festival{Name: "Winter Solstice", Significance: "Longest night of the year",
		Observances: []string{"Light festivals", "Fire rituals"}}},
}

// getSeasonalFestivals returns the solstice or equinox whose exact moment falls on
// date's calendar day in date.Location().
func (fc *FestivalCalendar) getSeasonalFestivals(date time.Time) []Festival {
	sunLongitude := func(t time.Time) float64 {
		jd := float64(ephemeris.TimeToJulianDay(t.Add(terrestrialTimeOffset)))
		return normalizeLongitude(solar.ApparentLongitude(base.J2000Century(jd)).Deg())
	}
	year, month, day := date.Date()
	start := time.Date(year, month, day, 0, 0, 0, 0, date.Location())
	from, to := sunLongitude(start), sunLongitude(start.AddDate(0, 0, 1))

	var festivals []Festival
	for _, event := range seasonalEvents {
		if signedDelta(from, event.longitude) < 0 && signedDelta(to, event.longitude) >= 0 {
			festival := event.festival
			festival.Date = date
			festival.Type = "seasonal"
			festivals = append(festivals, festival)
		}
	}
	return festivals
}

// Helper function to get festival names as strings (for API compatibility)
func GetFestivalNamesForDate(ctx context.Context, manager *ephemeris.Manager, date time.Time, location Location, tithiNumber int) ([]string, error) {
	fc := NewFestivalCalendarWithEphemeris(manager)
	festivals, err := fc.GetFestivalsForDate(ctx, date, location, tithiNumber)
	if err != nil {
		return nil, err
	}

	var names []string
	for _, festival := range festivals {
		names = append(names, festival.Name)
	}

	return names, nil
}
