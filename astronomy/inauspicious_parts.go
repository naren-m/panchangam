package astronomy

import "time"

// InauspiciousKind selects one of the three weekday-based inauspicious periods.
type InauspiciousKind int

const (
	RahuKalamKind InauspiciousKind = iota
	YamagandamKind
	GulikaKalamKind
)

// inauspiciousParts holds the traditional part (1-8, counted from sunrise) of the
// eight-part daytime for each weekday, indexed by time.Weekday (Sunday = 0).
var inauspiciousParts = map[InauspiciousKind][7]int{
	RahuKalamKind:   {8, 2, 7, 5, 6, 4, 3},
	YamagandamKind:  {5, 4, 3, 2, 1, 7, 6},
	GulikaKalamKind: {7, 6, 5, 4, 3, 2, 1},
}

// InauspiciousPart returns the 1-based part of the eight-part day occupied by
// the given period on the given weekday.
func InauspiciousPart(kind InauspiciousKind, weekday time.Weekday) int {
	return inauspiciousParts[kind][weekday]
}
