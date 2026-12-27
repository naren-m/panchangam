package panchangam

import (
	"strings"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// MethodDrik is the only calculation method the app computes.
const MethodDrik = "Drik"

// ResolveCalculationMethod returns MethodDrik for an empty or "Drik" request.
// Any other value is an error, so a Drik result never carries another name.
// See docs/CALCULATION_METHODS.md.
func ResolveCalculationMethod(method string) (string, error) {
	if method == "" || strings.EqualFold(method, MethodDrik) {
		return MethodDrik, nil
	}
	return "", status.Errorf(codes.InvalidArgument,
		"calculation_method %q is not supported yet; use %q", method, MethodDrik)
}
