# LandWise

Check a piece of land's recorded history before you buy it. Enter coordinates, a PIN code, or drop a pin on the map. LandWise collects real data (past earthquakes, heavy rain, elevation and slope, soil) and explains it in plain language. It makes no predictions.

## Hybrid AI (Firebase AI Logic)
- Quick summary and Q&A: `InferenceMode.PREFER_ON_DEVICE` (Gemini Nano in Chrome, falls back to the cloud).
- Detailed report: `InferenceMode.ONLY_IN_CLOUD`.
- Each answer shows a badge: "On your device" or "Cloud".
- App Check runs with a debug token.

## Data sources (free, no keys)
Open-Meteo (elevation, rain history), USGS (earthquakes), SoilGrids (soil), OpenStreetMap Nominatim (PIN code lookup and map tiles).

## Run it
1. Copy `.env.example` to `.env` and fill in your Firebase web app values.
2. `npm install`
3. `npm run dev`, then open the address shown in Chrome (desktop).

Indicative information only. Not a survey, legal or valuation report. No record found does not prove nothing happened.

License: MIT
