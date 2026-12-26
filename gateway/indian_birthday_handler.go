package gateway

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/naren-m/panchangam/astronomy"
	"github.com/naren-m/panchangam/astronomy/ephemeris"
)

// maxBirthdayBodyBytes caps the request body. A valid body is well under 1 KB.
const maxBirthdayBodyBytes = 4 << 10

const defaultBirthdayYears = 5

// birthdayNow is the clock for the first reported birthday; tests replace it.
var birthdayNow = time.Now

type birthdayCoordinates struct {
	Lat *float64 `json:"lat"`
	Lng *float64 `json:"lng"`
}

type birthdayResidence struct {
	Lat      *float64 `json:"lat"`
	Lng      *float64 `json:"lng"`
	Timezone string   `json:"timezone"`
}

// indianBirthdayRequest is the JSON body. Unknown fields, including any name field, are rejected.
type indianBirthdayRequest struct {
	BirthDate  string               `json:"birth_date"`
	BirthTime  string               `json:"birth_time"`
	Timezone   string               `json:"timezone"`
	BirthPlace *birthdayCoordinates `json:"birth_place"`
	Residence  *birthdayResidence   `json:"residence"`
	Years      *int                 `json:"years"`
	// From is the first date to report (YYYY-MM-DD at the residence). Empty or missing means today.
	From *string `json:"from"`
}

type indianBirthdayResponse struct {
	CalendarSystem string                `json:"calendar_system"`
	Birth          indianBirthdayBirth   `json:"birth"`
	Birthdays      []indianBirthdayEntry `json:"birthdays"`
	Warnings       []string              `json:"warnings"`
}

type indianBirthdayBirth struct {
	Tithi         indianBirthdayTithi     `json:"tithi"`
	LunarMonth    string                  `json:"lunar_month"`
	IsAdhikaMonth bool                    `json:"is_adhika_month"`
	Nakshatra     indianBirthdayNakshatra `json:"nakshatra"`
}

type indianBirthdayTithi struct {
	Number    int    `json:"number"`
	Name      string `json:"name"`
	Paksha    string `json:"paksha"`
	PakshaDay int    `json:"paksha_day"`
}

type indianBirthdayNakshatra struct {
	Number int    `json:"number"`
	Name   string `json:"name"`
	Pada   int    `json:"pada"`
}

type indianBirthdayEntry struct {
	Date      string `json:"date"`
	Rule      string `json:"rule"`
	MonthRule string `json:"month_rule"`
}

// birthdayBadParam writes a 400 that names the parameter and never repeats its value.
func birthdayBadParam(w http.ResponseWriter, r *http.Request, parameter string) {
	writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_PARAMETER",
		"Missing or invalid parameter", map[string]interface{}{"parameter": parameter})
}

func validCoordinates(lat, lng *float64) bool {
	return lat != nil && lng != nil && *lat >= -90 && *lat <= 90 && *lng >= -180 && *lng <= 180
}

func loadBirthdayZone(name string) (*time.Location, bool) {
	if name == "" || strings.EqualFold(name, "local") {
		return nil, false
	}
	loc, err := time.LoadLocation(name)
	return loc, err == nil
}

// handleIndianBirthday finds Indian birthdays on the Gregorian calendar.
// It never logs, caches or stores the request body, and runs the calculation without recorded spans.
func (g *GatewayServer) handleIndianBirthday() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if r.URL.RawQuery != "" {
			// Birth details must not travel in a URL; the logging middleware writes the query.
			writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_REQUEST",
				"Query parameters are not accepted", nil)
			return
		}

		var req indianBirthdayRequest
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBirthdayBodyBytes))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&req); err != nil {
			var tooLarge *http.MaxBytesError
			if errors.As(err, &tooLarge) {
				writeErrorResponse(w, r, http.StatusRequestEntityTooLarge, "BODY_TOO_LARGE", "Request body is too large", nil)
				return
			}
			var wrongType *json.UnmarshalTypeError
			if errors.As(err, &wrongType) && wrongType.Field == "from" {
				birthdayBadParam(w, r, "from")
				return
			}
			writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_BODY",
				"Request body must be JSON with only the documented fields", nil)
			return
		}
		if _, err := dec.Token(); err != io.EOF {
			writeErrorResponse(w, r, http.StatusBadRequest, "INVALID_BODY",
				"Request body must be JSON with only the documented fields", nil)
			return
		}

		birthTZ, ok := loadBirthdayZone(req.Timezone)
		if !ok {
			birthdayBadParam(w, r, "timezone")
			return
		}
		birthDate, err := time.ParseInLocation("2006-01-02", req.BirthDate, birthTZ)
		if err != nil || birthDate.Year() < 1900 || birthDate.After(birthdayNow().In(birthTZ)) {
			birthdayBadParam(w, r, "birth_date")
			return
		}
		var clock time.Duration
		timeKnown := req.BirthTime != ""
		if timeKnown {
			parsed, err := time.Parse("15:04", req.BirthTime)
			if err != nil {
				birthdayBadParam(w, r, "birth_time")
				return
			}
			clock = time.Duration(parsed.Hour())*time.Hour + time.Duration(parsed.Minute())*time.Minute
		}
		if req.BirthPlace == nil || !validCoordinates(req.BirthPlace.Lat, req.BirthPlace.Lng) {
			birthdayBadParam(w, r, "birth_place")
			return
		}
		if req.Residence == nil || !validCoordinates(req.Residence.Lat, req.Residence.Lng) {
			birthdayBadParam(w, r, "residence")
			return
		}
		residenceTZ, ok := loadBirthdayZone(req.Residence.Timezone)
		if !ok {
			birthdayBadParam(w, r, "residence.timezone")
			return
		}
		years := defaultBirthdayYears
		if req.Years != nil {
			years = *req.Years
		}
		if years < 1 || years > astronomy.MaxBirthdayYears {
			birthdayBadParam(w, r, "years")
			return
		}

		from := birthdayNow().In(residenceTZ)
		if req.From != nil && *req.From != "" {
			parsed, err := time.ParseInLocation("2006-01-02", *req.From, residenceTZ)
			if err != nil || parsed.Year() < 1900 || parsed.Year() > from.Year()+100 {
				birthdayBadParam(w, r, "from")
				return
			}
			from = parsed
			// A birthday is after the birth. Both strings are YYYY-MM-DD, so they order as dates.
			if *req.From <= req.BirthDate {
				y, m, d := birthDate.Date()
				from = time.Date(y, m, d+1, 0, 0, 0, 0, residenceTZ)
			}
		}

		// The cache belongs to this request and is closed when it ends: Close stops its cleanup goroutine
		// and drops its entries, so no birth-derived Julian day outlives the request.
		cache := ephemeris.NewMemoryCache(2000, time.Hour)
		defer func() { _ = cache.Close() }()
		manager := ephemeris.NewManager(ephemeris.NewSwissProvider(), nil, cache)
		result, err := astronomy.NewBirthdayCalculator(manager).FindIndianBirthdays(r.Context(), astronomy.BirthdayRequest{
			BirthDate:   birthDate,
			BirthClock:  clock,
			TimeKnown:   timeKnown,
			BirthTZ:     birthTZ,
			BirthPlace:  astronomy.Location{Latitude: *req.BirthPlace.Lat, Longitude: *req.BirthPlace.Lng},
			Residence:   astronomy.Location{Latitude: *req.Residence.Lat, Longitude: *req.Residence.Lng},
			ResidenceTZ: residenceTZ,
			From:        from,
			Years:       years,
		})
		if err != nil {
			writeErrorResponse(w, r, http.StatusInternalServerError, "CALCULATION_FAILED", "Birthday calculation failed", nil)
			return
		}

		resp := indianBirthdayResponse{
			CalendarSystem: "Amanta",
			Birth: indianBirthdayBirth{
				Tithi: indianBirthdayTithi{
					Number: result.Birth.TithiNumber, Name: result.Birth.TithiName,
					Paksha: result.Birth.Paksha, PakshaDay: result.Birth.PakshaDay,
				},
				LunarMonth:    result.Birth.LunarMonth,
				IsAdhikaMonth: result.Birth.IsAdhikaMonth,
				Nakshatra: indianBirthdayNakshatra{
					Number: result.Birth.NakshatraNo, Name: result.Birth.NakshatraName, Pada: result.Birth.NakshatraPada,
				},
			},
			Birthdays: make([]indianBirthdayEntry, 0, len(result.Dates)),
			Warnings:  append([]string{}, result.Warnings...),
		}
		for _, d := range result.Dates {
			resp.Birthdays = append(resp.Birthdays, indianBirthdayEntry{Date: d.Date, Rule: d.Rule, MonthRule: d.MonthRule})
		}

		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		if err := json.NewEncoder(w).Encode(resp); err != nil {
			logger.Error("Failed to encode birthday response")
		}
	}
}
