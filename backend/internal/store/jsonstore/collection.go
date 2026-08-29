package jsonstore

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"sync"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
)

// collection is a generic, mutex-guarded, file-backed slice of T. Every read
// and write crosses a clone boundary so callers can never mutate stored state
// by aliasing. Writes are atomic (temp file + rename).
type collection[T any] struct {
	mu    sync.RWMutex
	path  string
	items []T
	idOf  func(T) string
}

// newCollection builds a collection backed by <dataDir>/<name>.json. When that
// file is missing or empty and seed is true, it hydrates from
// <seedDir>/<name>.json and writes the seeded data through to the target. seedDir
// is independent of dataDir so a fresh mounted volume (dataDir) still seeds from
// the image-baked seed files.
func newCollection[T any](dataDir, seedDir, name string, idOf func(T) string, seed bool) (*collection[T], error) {
	c := &collection[T]{
		path: filepath.Join(dataDir, name+".json"),
		idOf: idOf,
	}
	seedPath := filepath.Join(seedDir, name+".json")
	if err := c.load(seedPath, seed); err != nil {
		return nil, err
	}
	return c, nil
}

func (c *collection[T]) load(seedPath string, seed bool) error {
	c.mu.Lock()
	defer c.mu.Unlock()

	data, err := os.ReadFile(c.path)
	switch {
	case err == nil && len(bytes.TrimSpace(data)) > 0:
		// Existing, non-empty collection file wins.
		return json.Unmarshal(data, &c.items)
	case err != nil && !os.IsNotExist(err):
		return err
	}

	// File missing or empty: optionally seed.
	if seed {
		sdata, serr := os.ReadFile(seedPath)
		if serr == nil && len(bytes.TrimSpace(sdata)) > 0 {
			if uerr := json.Unmarshal(sdata, &c.items); uerr != nil {
				return uerr
			}
			return c.persistLocked()
		}
	}
	c.items = []T{}
	return nil
}

// persistLocked atomically writes the current items to disk. Caller holds the
// write lock.
func (c *collection[T]) persistLocked() error {
	if c.items == nil {
		c.items = []T{}
	}
	data, err := json.MarshalIndent(c.items, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(c.path), 0o755); err != nil {
		return err
	}
	tmp := c.path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return err
	}
	// Atomic replace: readers never observe a partially written file.
	return os.Rename(tmp, c.path)
}

func (c *collection[T]) list() ([]T, error) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	out := make([]T, 0, len(c.items))
	for _, it := range c.items {
		cl, err := clone(it)
		if err != nil {
			return nil, err
		}
		out = append(out, cl)
	}
	return out, nil
}

func (c *collection[T]) get(id string) (T, error) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	for _, it := range c.items {
		if c.idOf(it) == id {
			return clone(it)
		}
	}
	var zero T
	return zero, domain.ErrNotFound
}

func (c *collection[T]) create(item T) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	id := c.idOf(item)
	for _, it := range c.items {
		if c.idOf(it) == id {
			return domain.ErrConflict
		}
	}
	cl, err := clone(item)
	if err != nil {
		return err
	}
	c.items = append(c.items, cl)
	return c.persistLocked()
}

func (c *collection[T]) update(item T) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	id := c.idOf(item)
	for i, it := range c.items {
		if c.idOf(it) == id {
			cl, err := clone(item)
			if err != nil {
				return err
			}
			c.items[i] = cl
			return c.persistLocked()
		}
	}
	return domain.ErrNotFound
}

// mutate applies fn to the stored item with the given id while holding the
// write lock, then persists it. This is the only way to perform a
// read-modify-write without a TOCTOU window: fn observes the committed state
// and its result is written before any other caller can read. If fn returns an
// error, nothing is persisted. Returns a clone of the mutated item.
func (c *collection[T]) mutate(id string, fn func(T) error) (T, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	var zero T
	for i, it := range c.items {
		if c.idOf(it) != id {
			continue
		}
		// Operate on a clone so a failed fn cannot leave partial mutations
		// behind on the stored item.
		working, err := clone(it)
		if err != nil {
			return zero, err
		}
		if err := fn(working); err != nil {
			return zero, err
		}
		c.items[i] = working
		if err := c.persistLocked(); err != nil {
			return zero, err
		}
		return clone(working)
	}
	return zero, domain.ErrNotFound
}

// find returns clones of every item matching pred (never nil).
func (c *collection[T]) find(pred func(T) bool) ([]T, error) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	out := make([]T, 0)
	for _, it := range c.items {
		if pred(it) {
			cl, err := clone(it)
			if err != nil {
				return nil, err
			}
			out = append(out, cl)
		}
	}
	return out, nil
}

// findOne returns a clone of the first item matching pred, or ErrNotFound.
func (c *collection[T]) findOne(pred func(T) bool) (T, error) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	for _, it := range c.items {
		if pred(it) {
			return clone(it)
		}
	}
	var zero T
	return zero, domain.ErrNotFound
}

// clone deep-copies v via a JSON round-trip. This keeps stored state fully
// isolated from callers regardless of nested pointers/slices/maps.
func clone[T any](v T) (T, error) {
	var out T
	b, err := json.Marshal(v)
	if err != nil {
		return out, err
	}
	if err := json.Unmarshal(b, &out); err != nil {
		return out, err
	}
	return out, nil
}
