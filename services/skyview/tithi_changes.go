package skyview

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/naren-m/panchangam/astronomy"
	"github.com/naren-m/panchangam/astronomy/ephemeris"
)

// TithiChange is one moment the real Moon minus Sun passes a multiple of 12
// degrees, and the moment the book's Moon minus Sun passes the same one.
type TithiChange struct {
	// Boundary is that multiple of 12, in degrees from 0 to 348.
	Boundary int       `json:"boundary_degrees"`
	SkyTime  time.Time `json:"sky_time"`
	BookTime time.Time `json:"book_time"`
}

// tithiDay holds the changes of the day [from, to) at one place.
type tithiDay struct {
	latitude, longitude float64
	from, to            time.Time
	changes             []TithiChange
}

// A series starts at sunrise cut to whole seconds, which is still that day.
const sunriseSlack = time.Minute

// tithiChanges lists the changes from the sunrise at or before t to the next one.
func (s *SkyViewService) tithiChanges(ctx context.Context, observer Observer, t time.Time) ([]TithiChange, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	at := t.Add(sunriseSlack)
	if d := s.day; d.latitude == observer.Latitude && d.longitude == observer.Longitude &&
		!at.Before(d.from) && at.Before(d.to) {
		return d.changes, nil
	}

	from, to, err := sunriseDay(ctx, observer, at)
	if err != nil {
		return nil, err
	}

	cache := ephemeris.NewMemoryCache(100, time.Hour)
	defer func() { _ = cache.Close() }()
	intervals, err := astronomy.CalculateTithiIntervals(ctx,
		ephemeris.NewManager(s.ephemerisProvider, nil, cache), from, to)
	if err != nil {
		return nil, fmt.Errorf("failed to find the sky's tithi changes: %w", err)
	}

	// The first tithi began before this sunrise; each later one is a change.
	changes := []TithiChange{}
	for _, interval := range intervals[1:] {
		boundary := (interval.Number - 1) * 12
		changes = append(changes, TithiChange{
			Boundary: boundary,
			SkyTime:  interval.Start.UTC(),
			BookTime: bookTime(interval.Start, boundary),
		})
	}
	s.day = tithiDay{observer.Latitude, observer.Longitude, from, to, changes}
	return changes, nil
}

// sunriseDay returns the sunrise at or before t and the one after it.
func sunriseDay(ctx context.Context, observer Observer, t time.Time) (from, to time.Time, err error) {
	zone, err := time.LoadLocation(observer.Timezone)
	if err != nil {
		zone = time.UTC // Sunrise instants hardly depend on the zone; it only picks the date.
	}
	location := astronomy.Location{Latitude: observer.Latitude, Longitude: observer.Longitude}
	year, month, day := t.In(zone).Date()
	sunrise := func(offset int) (time.Time, error) {
		date := time.Date(year, month, day+offset, 0, 0, 0, 0, zone)
		sun, err := astronomy.CalculateSunTimesWithContext(ctx, location, date)
		if err != nil {
			return time.Time{}, fmt.Errorf("failed to calculate sunrise: %w", err)
		}
		// A polar day or night comes back as one placeholder time for both.
		if sun.Sunrise.Equal(sun.Sunset) {
			return time.Time{}, errors.New("no sunrise on this date at this place")
		}
		return sun.Sunrise, nil
	}

	today, err := sunrise(0)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	if t.Before(today) {
		from, err = sunrise(-1)
		return from, today, err
	}
	to, err = sunrise(1)
	return today, to, err
}
