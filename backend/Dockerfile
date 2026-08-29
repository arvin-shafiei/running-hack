# ---- build stage ----
FROM golang:1.23-alpine AS build
WORKDIR /src

# Module has no external dependencies, so caching go.mod alone is enough.
COPY go.mod ./
RUN go mod download

COPY . .
# Static binary: no cgo, stripped, reproducible.
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/server ./cmd/server

# ---- final stage ----
FROM alpine:3.20
RUN apk add --no-cache ca-certificates && adduser -D -u 10001 app
WORKDIR /app

COPY --from=build /out/server /app/server
# Ship the seed data so the store can hydrate on first run.
COPY --from=build /src/data/seed /app/data/seed
RUN chown -R app:app /app

USER app
ENV PORT=8080 \
    DATA_DIR=/app/data \
    CORS_ORIGIN=http://localhost:3000 \
    SEED=true

EXPOSE 8080
ENTRYPOINT ["/app/server"]
