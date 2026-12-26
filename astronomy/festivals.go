package astronomy

import (
	"context"
	"fmt"
	"time"

	"github.com/naren-m/panchangam/astronomy/ephemeris"
	"github.com/naren-m/panchangam/observability"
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
// sunrise (1-30). location is used for sunrise (to find the lunar month) and sunset
// (to place Diwali).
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

	// Check lunar festivals (Tithi-based)
	if lunarFestivals, exists := fc.lunarFestivals[tithiNumber]; exists {
		var month *LunarMonth
		if fc.lunarMonths != nil {
			sun, err := CalculateSunTimesWithContext(ctx, location, date)
			if err != nil {
				span.RecordError(err)
				return nil, fmt.Errorf("failed to calculate sunrise for lunar month: %w", err)
			}
			month, err = fc.lunarMonths.LunarMonthAt(ctx, sun.Sunrise)
			if err != nil {
				span.RecordError(err)
				return nil, err
			}
		}
		for _, festival := range lunarFestivals {
			festival.Date = date
			festival.Name = lunarFestivalName(festival.Name, month, tithiNumber)
			festivals = append(festivals, festival)

			span.AddEvent("Lunar festival found", trace.WithAttributes(
				attribute.String("festival_name", festival.Name),
				attribute.String("festival_type", festival.Type),
				attribute.Int("tithi", tithiNumber),
			))
		}
	}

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
		Significance: "Festival of lights, Lakshmi Puja on the Ashwin Amavasya evening",
		Observances:  []string{"Lakshmi Puja", "Lighting lamps", "Sharing sweets"},
	}}, nil
}

// ekadashiNames holds the Amanta (Shukla, Krishna) Ekadashi names for each lunar month.
var ekadashiNames = map[string][2]string{
	"Chaitra":      {"Kamada", "Varuthini"},
	"Vaishakha":    {"Mohini", "Apara"},
	"Jyeshtha":     {"Nirjala", "Yogini"},
	"Ashadha":      {"Devshayani", "Kamika"},
	"Shravana":     {"Shravana Putrada", "Aja"},
	"Bhadrapada":   {"Parsva", "Indira"},
	"Ashwin":       {"Papankusha", "Rama"},
	"Kartik":       {"Devutthana", "Utpanna"},
	"Margashirsha": {"Mokshada", "Saphala"},
	"Pausha":       {"Pausha Putrada", "Shattila"},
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

// getSeasonalFestivals returns seasonal festivals for specific months
func (fc *FestivalCalendar) getSeasonalFestivals(date time.Time) []Festival {
	var festivals []Festival
	month := date.Month()

	switch month {
	case time.March:
		if date.Day() >= 20 && date.Day() <= 22 {
			festivals = append(festivals, Festival{
				Name:         "Spring Equinox",
				Date:         date,
				Type:         "seasonal",
				Significance: "Beginning of spring season",
				Observances:  []string{"Nature worship", "Spring cleaning", "New plantings"},
			})
		}

	case time.June:
		if date.Day() >= 20 && date.Day() <= 22 {
			festivals = append(festivals, Festival{
				Name:         "Summer Solstice",
				Date:         date,
				Type:         "seasonal",
				Significance: "Longest day of the year",
				Observances:  []string{"Sun worship", "Early morning prayers"},
			})
		}

	case time.September:
		if date.Day() >= 22 && date.Day() <= 24 {
			festivals = append(festivals, Festival{
				Name:         "Autumn Equinox",
				Date:         date,
				Type:         "seasonal",
				Significance: "Beginning of autumn season",
				Observances:  []string{"Harvest celebrations", "Ancestor worship"},
			})
		}

	case time.December:
		if date.Day() >= 20 && date.Day() <= 22 {
			festivals = append(festivals, Festival{
				Name:         "Winter Solstice",
				Date:         date,
				Type:         "seasonal",
				Significance: "Longest night of the year",
				Observances:  []string{"Light festivals", "Fire rituals"},
			})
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
