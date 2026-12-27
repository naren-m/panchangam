package panchangam

import (
	"context"
	"testing"

	"github.com/naren-m/panchangam/astronomy"
	ppb "github.com/naren-m/panchangam/proto"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Spot checks of names per language. The expected spellings are the common
// almanac forms; no source page was opened to check them, so they are unreviewed.
func TestLocalizedNames(t *testing.T) {
	cases := []struct {
		locale  string
		kind    astronomy.LimbKind
		number  int
		english string
		want    string
	}{
		{"ta", astronomy.LimbTithi, 4, "Chathurthi", "சதுர்த்தி"},
		{"ta_IN", astronomy.LimbNakshatra, 6, "Ardra", "திருவாதிரை"},
		{"ta", astronomy.LimbNakshatra, 22, "Shravana", "திருவோணம்"},
		{"ta", astronomy.LimbYoga, 23, "Shubha", "சுப"},
		{"ta", astronomy.LimbKarana, 1, "Kintughna", "கிம்ஸ்துக்ன"},
		{"ta", astronomy.LimbKarana, 6, "Gara", "Gara"},
		{"ml", astronomy.LimbNakshatra, 1, "Ashwini", "അശ്വതി"},
		{"bn", astronomy.LimbTithi, 15, "Pournima", "পূর্ণিমা"},
		{"gu", astronomy.LimbTithi, 30, "Amavasya", "અમાવસ્યા"},
		{"mr", astronomy.LimbTithi, 11, "Ekadashi", "एकादशी"},
		{"hi", astronomy.LimbTithi, 11, "Ekadashi", "Ekadashi"},
		{"xx", astronomy.LimbNakshatra, 2, "Bharani", "Bharani"},
		{"en", astronomy.LimbTithi, 4, "Chathurthi", "Chathurthi"},
		{"", astronomy.LimbNakshatra, 2, "Bharani", "Bharani"},
	}
	for _, c := range cases {
		assert.Equal(t, c.want, localName(c.kind, c.number, c.english, c.locale), "%s %s %d", c.locale, c.kind, c.number)
	}

	// The response builder gets localized copies; the calculated values stay as they were.
	elements := &panchangamElements{
		tithi:     &astronomy.TithiInfo{Number: 4, TraditionalName: "Chathurthi"},
		nakshatra: &astronomy.NakshatraInfo{Number: 2, Name: "Bharani"},
		yoga:      &astronomy.YogaInfo{Number: 2, Name: "Priti"},
		karana:    &astronomy.KaranaInfo{Number: 2, Name: "Bava"},
	}
	got := localizeElements(elements, "ta")
	assert.Equal(t, []string{"சதுர்த்தி", "பரணி", "பிரீதி", "பவ"},
		[]string{got.tithi.TraditionalName, got.nakshatra.Name, got.yoga.Name, got.karana.Name})
	assert.Equal(t, "Bharani", elements.nakshatra.Name)

	// Through Get, the request locale reaches both the summary fields and the intervals.
	server := NewPanchangamServer()
	req := &ppb.GetPanchangamRequest{Date: "2026-08-28", Latitude: 13.08, Longitude: 80.27, Timezone: "Asia/Kolkata"}
	english, err := server.Get(context.Background(), req)
	require.NoError(t, err)
	req.Locale = "ta"
	tamil, err := server.Get(context.Background(), req)
	require.NoError(t, err)
	en, ta := english.PanchangamData, tamil.PanchangamData
	assert.NotEqual(t, en.Nakshatra, ta.Nakshatra)
	assert.Regexp(t, `\p{Tamil}`, ta.Nakshatra)
	assert.Regexp(t, `\p{Tamil}`, ta.Tithi)
	assert.Regexp(t, `\p{Tamil}`, ta.LimbIntervals[0].Name)
	assert.NotRegexp(t, `\p{Tamil}`, en.LimbIntervals[0].Name)
}
