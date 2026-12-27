package panchangam

import (
	"context"
	"testing"
	"time"

	ppb "github.com/naren-m/panchangam/proto"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Sources for the expected values. They were written from these publications without
// fetching them again.
//   - 12-month rows: solar month names from Sewell and Dikshit, The Indian Calendar
//     (1896), Table II, on the 1st of each month of 2026, which is inside a solar month.
//   - Dated rows: the published calendar named in the row.
func TestRegionalMonth(t *testing.T) {
	type row struct {
		source, region, date, system, month, calendar, convention string
		lat, lon                                                  float64
	}
	tamil := row{region: "Tamil Nadu", system: "Amanta", calendar: "Tamil solar month",
		convention: "The year starts with Chithirai.", lat: 13.08, lon: 80.27}
	kerala := row{region: "Kerala", system: "Amanta", calendar: "Malayalam solar month",
		convention: "The year starts with Chingam.", lat: 8.52, lon: 76.94}
	bengal := row{region: "West Bengal", system: "Purnimanta", calendar: "Bengali solar month",
		convention: "The year starts with Boishakh.", lat: 22.57, lon: 88.36}
	gujarat := row{region: "Gujarat", system: "Amanta", calendar: "Gujarati Amanta lunar month",
		convention: "The year starts with Kartik.", lat: 23.02, lon: 72.57}
	maharashtra := row{region: "Maharashtra", system: "Amanta", calendar: "Marathi Amanta lunar month",
		convention: "The year starts with Chaitra.", lat: 19.08, lon: 72.88}
	on := func(r row, date, month, source string) row {
		r.date, r.month, r.source = date, month, source
		return r
	}
	alias := on(bengal, "2026-05-09", "Boishakh", "same as West Bengal")
	alias.region = "Bengal"

	rows := []row{
		on(tamil, "2026-08-03", "Aadi", "Drik Panchang Tamil calendar: Aadi Perukku is 18 Aadi"),
		on(kerala, "2026-08-26", "Chingam", "Drik Panchang Malayalam calendar: Thiruvonam is in Chingam"),
		on(bengal, "2026-05-09", "Boishakh", "Government of West Bengal holidays: Rabindra Jayanti is 25 Boishakh"),
		alias,
		on(gujarat, "2026-11-10", "Kartik", "Drik Panchang Gujarati calendar: Bestu Varas is Kartak Sud 1"),
		on(maharashtra, "2026-09-14", "Bhadrapada", "Drik Panchang Marathi calendar: Ganesh Chaturthi is in Bhadrapada"),
		{source: "city, no regional month", region: "Mumbai", date: "2026-09-14", system: "Amanta", lat: 19.08, lon: 72.88},
		{source: "unknown region, as before", region: "California", date: "2026-09-14", system: "Purnimanta", lat: 19.08, lon: 72.88},
		{source: "empty region, as before", date: "2026-09-14", system: "Purnimanta", lat: 19.08, lon: 72.88},
	}

	// January to December.
	for _, solar := range []struct {
		base   row
		months [12]string
	}{
		{tamil, [12]string{"Margazhi", "Thai", "Maasi", "Panguni", "Chithirai", "Vaikasi", "Aani", "Aadi", "Avani", "Purattasi", "Aippasi", "Karthigai"}},
		{kerala, [12]string{"Dhanu", "Makaram", "Kumbham", "Meenam", "Medam", "Edavam", "Mithunam", "Karkidakam", "Chingam", "Kanni", "Thulam", "Vrischikam"}},
		{bengal, [12]string{"Poush", "Magh", "Falgun", "Choitro", "Boishakh", "Joishtho", "Asharh", "Shrabon", "Bhadro", "Ashwin", "Kartik", "Ogrohayon"}},
	} {
		for i, month := range solar.months {
			date := time.Date(2026, time.Month(i+1), 1, 0, 0, 0, 0, time.UTC).Format("2006-01-02")
			rows = append(rows, on(solar.base, date, month, "Sewell and Dikshit, Table II"))
		}
	}

	server := NewPanchangamServer()
	for _, r := range rows {
		t.Run(r.region+" "+r.date, func(t *testing.T) {
			resp, err := server.Get(context.Background(), &ppb.GetPanchangamRequest{
				Date: r.date, Latitude: r.lat, Longitude: r.lon, Timezone: "Asia/Kolkata", Region: r.region,
			})
			require.NoError(t, err)
			data := resp.PanchangamData
			assert.Contains(t, data.Tithi, "("+r.system+")", r.source)
			if r.month == "" {
				assert.Nil(t, data.RegionalMonth, r.source)
				return
			}
			require.NotNil(t, data.RegionalMonth, r.source)
			assert.Equal(t, r.month, data.RegionalMonth.Name, r.source)
			assert.Equal(t, r.calendar, data.RegionalMonth.Calendar)
			assert.Equal(t, r.convention, data.RegionalMonth.Convention)
		})
	}
}
