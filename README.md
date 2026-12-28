# 🚋 HSL-LIVE

[![Live app](https://img.shields.io/badge/Live-hsl.saavuori.live-00b894?style=for-the-badge&logo=react)](https://hsl.saavuori.live/)
[![Changelog](https://img.shields.io/badge/Changelog-GitHub%20Pages-0984e3?style=for-the-badge&logo=github)](https://saavuori.github.io/ratikka/)

A live map of Helsinki's trams, buses, metro, commuter trains and ferries. Try it at **[hsl.saavuori.live](https://hsl.saavuori.live/)**.

![Live map of central Helsinki with trams, buses, metro and trains](docs/screenshots/desktop-live-map.webp)

## Features

- **Live map** – every vehicle moves smoothly along its route, in 2D or 3D, on a light, dark or aerial map.
- **Vehicle details** – speed, delay, doors, next stops and spacing to the vehicles ahead and behind. Follow one with the camera.
- **Departures** – live times for nearby and saved stops.
- **Journey planner** – search a destination, pick a route, and get told when to get off.
- **Ride along** – tap **I'm on board** and the app finds the vehicle you are in.
- **Traffic lights** – see which trams are asking a junction for priority, and the answer they get.
- **Replay** – play back the last seven days of tram traffic. Click the version number in the corner, or **Replay past days** in the phone's Map sheet.
- **Service alerts** – disruptions for the line, stop or vehicle you are looking at.

## Screenshots

### Desktop

| Vehicle details | Replay |
|---|---|
| ![A line 3 tram at a stop with its doors open, shown in a replay](docs/screenshots/desktop-vehicle.webp) | ![Afternoon tram traffic played back](docs/screenshots/desktop-replay.webp) |
| **3D map, following a tram** | **Aerial map** |
| ![3D buildings around a followed line 3 tram](docs/screenshots/desktop-3d.webp) | ![Tram lines over aerial imagery](docs/screenshots/desktop-aerial.webp) |

### Phone

| Home | Journey | Line | Map sheet |
|---|---|---|---|
| ![Map with search and next departures](docs/screenshots/mobile-home.webp) | ![Routes to Linnanmäki](docs/screenshots/mobile-journey.webp) | ![Stops of a line 2 departure](docs/screenshots/mobile-line.webp) | ![Vehicle, line and map style choices](docs/screenshots/mobile-map-sheet.webp) |

## Run it locally

You need Go 1.26, Node.js and a free [Digitransit API key](https://digitransit.fi/en/developers/api-registration/). Put the key in a `.env` file in the project root:

```bash
DIGITRANSIT_API_KEY=your-key
```

Start the backend and the frontend in two terminals:

```bash
cd backend && go run ./cmd/ratikka --no-redis   # port 8080
```

```bash
cd frontend && npm install && npm run dev       # http://localhost:5173
```

Run the tests:

```bash
cd backend && go test ./...
cd frontend && npm test && npm run lint
```

More options: [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md).

## Deploy

With Docker Compose, using the same `.env` file:

```bash
docker compose up --build -d
curl http://localhost/api/v1/health
```

On a clean RHEL server with Podman:

```bash
curl -sSL -O https://raw.githubusercontent.com/Saavuori/ratikka/main/deploy.sh && bash deploy.sh
```

## Configuration

Set these in `.env` or in the environment. Only the first one is required.

| Variable | What it does | Default |
|---|---|---|
| `DIGITRANSIT_API_KEY` | Key for Digitransit routing and maps | – |
| `DIGITRANSIT_MAP_API_KEY` | Separate map key. The map key is sent to browsers, so set this to keep the main key private. `docker-compose.yml` does not pass it on yet; add it there first | `DIGITRANSIT_API_KEY` |
| `MML_API_KEY` | [National Land Survey key](https://www.maanmittauslaitos.fi/rajapinnat/api-avaimen-ohje) for the aerial map. Without it the aerial map is hidden | – |
| `PORT` | Backend port | `8080` |
| `REDIS_URL` | Redis address | `redis://ratikka-cache:6379` |
| `NO_REDIS` | `true` keeps live data in memory instead of Redis | `false` |
| `MQTT_BROKER` | HSL's live vehicle feed | `tls://mqtt.hsl.fi:8883` |
| `REPLAY_DIR` | Where replay history is stored. `off` records nothing | `/data/replay` |
| `REPLAY_RETENTION_DAYS` | Days of history to keep, about 160 MB per day | `7`, or `1` if `REPLAY_DIR` is not set |
| `REPLAY_MODES` | Vehicle types to record, comma-separated | `tram` |

Grafana and InfluxDB settings are in [docs/MONITORING.md](docs/MONITORING.md).

## How it works

HSL publishes vehicle positions over MQTT. The Go backend reads them, keeps the latest in Redis and streams them to browsers over a WebSocket. Routes, stops, alerts and journeys come from Digitransit. The frontend is React, TypeScript and MapLibre GL, built into the Go binary.

| Folder | Contents |
|---|---|
| `backend/` | Go server |
| `frontend/` | React app |
| `docs/` | Detailed documentation |
| `monitoring/` | Grafana Alloy config and dashboard |
| `scripts/` | Changelog site generator |

## Documentation

- [API reference](docs/API_REFERENCE.md)
- [Local development](docs/LOCAL_DEVELOPMENT.md)
- [Releases, deployment and dependency updates](docs/CICD.md)
- [Monitoring](docs/MONITORING.md)
- [Icons and animations](docs/ICONS_AND_ANIMATIONS.md)
- [Changelog](CHANGELOG.md)
