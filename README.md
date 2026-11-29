# LandWise

Know your land before you buy. Enter coordinates or a postal code, or drop a pin on the map. LandWise collects real data for that spot and explains it in simple words: place, water nearby, soil, terrain, weather and seasons, past earthquakes and landslides, river flow history, farming ideas, and nearby places. It makes no predictions, and it never says "no records found" unless a source actually answered.

## The problem and the value
People buy land without knowing what has happened there: water nearby, soil, slope, past disasters, weather, and what is around it. That information is spread across many sites and hard to read. LandWise gathers it for one spot and explains it in plain words, so a buyer, farmer or builder can ask better questions before paying. It only checks information; it does not buy, sell or list land.

## Built during the contest
New project created during the submission period (Nov 11-30, 2026). No pre-existing code. Libraries: Firebase JS SDK, Leaflet, Vite. Built with help from an AI coding assistant (Claude). Icons and logo are original drawings.

## Firebase AI Logic (hybrid inference)
- Quick summary and Q&A: `InferenceMode.PREFER_ON_DEVICE` (Gemini Nano in Chrome, falls back to the cloud).
- Season-by-season farming plan and verdict: `InferenceMode.ONLY_IN_CLOUD`.
- Optional news check: cloud model with Google Search.
- Every AI answer shows a badge: "On your device" or "Cloud".
- App Check runs with a debug token.

## Data sources (free, no keys)
Open-Meteo (elevation, rain, weather, river flow), USGS (earthquakes), NASA landslide catalog, SoilGrids (soil), OpenStreetMap (map, places, water), World Bank ThinkHazard! (district hazard levels, when reachable).

## Credits
Open-Meteo (CC BY 4.0), OpenStreetMap contributors (ODbL), USGS earthquake catalog, NASA Global Landslide Catalog, ISRIC SoilGrids (CC BY 4.0), World Bank ThinkHazard!. Map: Leaflet.

## Run it
1. Copy `.env.example` to `.env` and fill in your Firebase web app values and an App Check debug token you registered in the Firebase console (App Check > Apps > Manage debug tokens).
2. `npm install`
3. `npm run dev`, then open the address shown in desktop Chrome.

## Testing the on-device AI
Use desktop Chrome. If the badge says "Cloud" for the quick summary, turn on Chrome's built-in model (chrome://flags, search "Prompt API for Gemini Nano", set to Enabled, relaunch) and wait for the model download. The app works either way.

Indicative information only. Not a survey, legal or valuation report.

License: MIT
