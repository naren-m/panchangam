package suryasiddhanta_test

import (
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Only the sky view may show the book's positions. Any other importer could put
// them into a tithi, nakshatra, calendar or festival result.
func TestOnlySkyViewImportsTheBook(t *testing.T) {
	const pkg = "github.com/naren-m/panchangam/astronomy/suryasiddhanta"
	root := filepath.Join("..", "..")
	var importers []string
	err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		name := entry.Name()
		if entry.IsDir() {
			if path != root && (strings.HasPrefix(name, ".") || name == "node_modules") {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			return nil
		}
		file, err := parser.ParseFile(token.NewFileSet(), path, nil, parser.ImportsOnly)
		if err != nil {
			return err
		}
		for _, spec := range file.Imports {
			if imported, _ := strconv.Unquote(spec.Path.Value); imported == pkg {
				rel, err := filepath.Rel(root, path)
				if err != nil {
					return err
				}
				importers = append(importers, filepath.ToSlash(rel))
			}
		}
		return nil
	})
	require.NoError(t, err)
	assert.Equal(t, []string{"services/skyview/skyview.go"}, importers)
}
