# Yatrio — "Your Journey. Your Way."
### AI-Powered Smart Travel Planning Platform

**Yatrio** is an editorial-grade, intelligent travel companion designed to help travellers discover authentic destinations across India, build realistic day-by-day itineraries, explore verified hotels and restaurants, calculate transparent trip budgets, and learn from real traveller experiences.

---

## 🌟 Key Features

1. **Editorial Travel Aesthetic**:
   - Palette: Deep Forest Green (`#174C3C`), Turquoise/Teal (`#2A9D8F`), Warm Saffron (`#F4A340`), Warm Ivory (`#FAF8F2`), Charcoal Text (`#202923`).
   - Dark Mode: Rich charcoal-forest surfaces with accessible contrast.
   - High-quality photography, rounded cards, clean spacing, and subtle micro-interactions.

2. **Interactive Destination Explorer (`/explore`, `/destinations/:id`)**:
   - Real-time search across cities, states, and regional tags.
   - Filters for budget tiers (Budget / Moderate / Luxury), regions (North, South, East, West), and travel styles.
   - **Triple View Switcher**: Grid cards, detailed List rows, and full-screen **Leaflet Interactive Map**.
   - Destination Detail pages with attraction highlights, best-time-to-visit seasonal advice, practical tips, and live coordinate weather.

3. **Live Meteorological Forecasts (Open-Meteo Integration)**:
   - Direct integration with Open-Meteo API using exact destination coordinates (no API key required).
   - Real-time temperature, condition interpretation, humidity, wind speed, and 5-day daily forecasts.
   - Weather-aware packing and activity recommendations.

4. **AI Trip Planner Wizard & Itinerary Studio (`/planner`, `/trips/:id`)**:
   - 4-step wizard collecting departure city, destination, dates, travellers, travel style, pace (relaxed, balanced, packed), budget, transport, dietary preferences, and accessibility notes.
   - **Backend Gemini AI Generation**: Proximity clustering to minimize transit fatigue, structuring morning, afternoon, and evening slots with local meal recommendations and lodging neighborhood suggestions.
   - **Deterministic Fallback Engine**: Generates realistic, geographic-clustered itineraries even when offline or if no Gemini key is provided.
   - **Interactive Studio Actions**:
     - Sequential Leaflet Route Map with numbered stop markers.
     - "Make This Trip ~20% Cheaper" instant AI re-budgeting.
     - "Make Schedule More Relaxed" pace adjustment.
     - Add / remove / swap activities.
     - Print-friendly PDF export modal (`/print`).
     - Shareable itinerary URL generation.

5. **Trip Budget Calculator (`/budget`)**:
   - Interactive allocation across Transport, Accommodation, Food, Activities, Shopping, and Buffer.
   - Real-time comparison between Planned Budget and Actual Expenses logged during the journey.
   - Live budget caution alerts if estimates exceed target benchmarks.
   - One-click CSV budget report export.

6. **Authentic Traveller Stories (`/experiences`)**:
   - Community-submitted travel reviews with reported spend in INR, transit modes, crowd levels, and lessons learned.
   - **Data-Integrity Guarantee**: Original user text is preserved verbatim. Gemini AI extracts structured takeaways and tags separately without altering user statements.

7. **Hotel & Restaurant Discovery (`/hotels`, `/restaurants`)**:
   - Curated accommodations with verified property links (no fake availability or checkout illusions).
   - Local dining guide with vegetarian-friendly filters, distance markers, and price tiers.

8. **User Dashboard & Collaborative Group Planning (`/my-trips`)**:
   - Saved itineraries, favorited destinations, and submitted reviews.
   - Collaborative group trip creator with shareable invite codes and activity voting.
   - Full support for both authenticated users (Firebase) and guest explorers (local storage sync).

---

## 🛠 Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide React icons, React Router v6, Leaflet.
- **Backend**: Node.js, Express, TypeScript, CORS, Dotenv, Axios.
- **AI**: Google Gemini API with fallback synthesis engine.
- **Maps**: Leaflet + OpenStreetMap & Geoapify API proxy.
- **Weather**: Open-Meteo API.
- **Auth & Storage**: Firebase Authentication & Firestore (with local fallback).

---

## 🚀 Running Yatrio Locally

### Prerequisites
- Node.js `v18+` or `v20+` (tested on `v24.14.0`)
- npm `v9+`

### 1. Installation
In the project root:
```bash
# Install root, client, and server dependencies
npm run install:all
```

### 2. Environment Configuration
Copy `.env.example` in both `server/` and `client/`:
```bash
# Server configuration
cp server/.env.example server/.env

# Client configuration
cp client/.env.example client/.env
```
*(All API keys are optional — Yatrio functions with built-in intelligent fallback generators out-of-the-box!)*

### 3. Start Development Servers
Run both backend (`http://localhost:5000`) and frontend (`http://localhost:5173`) concurrently:
```bash
npm run dev
```

### 4. Build for Production
```bash
npm run build
```

---

## 📄 License & Attribution
- Map tiles: &copy; [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Weather data: [Open-Meteo](https://open-meteo.com/).
- Photography: Wikimedia Commons & Unsplash licensed travel archives.
