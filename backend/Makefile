.PHONY: run build test tidy vet clean

# Run the API server from source.
run:
	go run ./cmd/server

# Build a static-ish binary into bin/server.
build:
	CGO_ENABLED=0 go build -o bin/server ./cmd/server

# Run all tests.
test:
	go test ./...

# Ensure go.mod/go.sum are tidy (should add no external deps).
tidy:
	go mod tidy

# Vet the whole module.
vet:
	go vet ./...

# Remove build artifacts.
clean:
	rm -rf bin
