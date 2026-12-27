package astronomy

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestGetFestivalInfo(t *testing.T) {
	// The words of each "how" line that restate the rule in the code.
	tests := []struct {
		name  string
		month string // Amanta month of the rule; empty for the solar festival
		words []string
	}{
		{"Vasant Panchami", "Magha", []string{"5th day of the waxing Moon", "in the morning"}},
		{"Maha Shivaratri", "Magha", []string{"14th day of the waning Moon", "middle of the night"}},
		{"Holi", "Phalguna", []string{"day after the evening", "is full"}},
		{"Ugadi", "Chaitra", []string{"1st day of the waxing Moon", "at sunrise"}},
		{"Rama Navami", "Chaitra", []string{"9th day of the waxing Moon", "at midday"}},
		{"Hanuman Jayanti", "Chaitra", []string{"is full at sunrise"}},
		{"Akshaya Tritiya", "Vaishakha", []string{"3rd day of the waxing Moon", "at sunrise"}},
		{"Guru Purnima", "Ashadha", []string{"is full at sunrise"}},
		{"Raksha Bandhan", "Shravana", []string{"is full at sunrise"}},
		{"Krishna Janmashtami", "Shravana", []string{"8th day of the waning Moon", "at sunrise"}},
		{"Ganesh Chaturthi", "Bhadrapada", []string{"4th day of the waxing Moon", "at midday"}},
		{"Navaratri begins", "Ashwin", []string{"1st day of the waxing Moon", "at sunrise"}},
		{"Durga Ashtami", "Ashwin", []string{"8th day of the waxing Moon", "at sunrise"}},
		{"Dussehra", "Ashwin", []string{"10th day of the waxing Moon", "in the afternoon"}},
		{"Dhanteras", "Ashwin", []string{"13th day of the waning Moon", "in the evening"}},
		{"Govardhan Puja", "Kartik", []string{"1st day of the waxing Moon", "at sunrise"}},
		{"Bhai Dooj", "Kartik", []string{"2nd day of the waxing Moon", "in the afternoon"}},
		{"Diwali", "Ashwin", []string{"new Moon day", "at sunset"}},
		{"Makara Sankranti", "", []string{"first sunset after the Sun enters", "Makara"}},
	}
	require.Len(t, tests, len(festivalTable)+2)

	ruleMonth := map[string]string{"Diwali": "Ashwin", "Makara Sankranti": ""}
	for _, rule := range festivalTable {
		ruleMonth[rule.name] = rule.month
	}

	seenWhat, seenHow := map[string]bool{}, map[string]bool{}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			// A name with no lines, here a plain lunar day, is left out.
			got := GetFestivalInfo([]string{"Phalguna Purnima", tt.name})
			require.Len(t, got, 1)
			info := got[0]
			assert.Equal(t, tt.name, info.Name)
			assert.NotEmpty(t, info.What)
			assert.NotEmpty(t, info.How)
			assert.False(t, seenWhat[info.What], "shared what line: %q", info.What)
			assert.False(t, seenHow[info.How], "shared how line: %q", info.How)
			seenWhat[info.What], seenHow[info.How] = true, true

			assert.Equal(t, ruleMonth[tt.name], tt.month)
			assert.Contains(t, info.How, tt.month)
			for _, word := range tt.words {
				assert.Contains(t, info.How, word)
			}
		})
	}
}
