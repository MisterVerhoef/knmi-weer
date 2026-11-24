# KNMI Weer

Persoonlijke, niet-commerciële weerwebapp voor **Nederland**. De app gebruikt het KNMI **HARMONIE-AROME** model via [Open-Meteo](https://open-meteo.com/en/docs/knmi-api), niet het generieke `knmi_seamless`-model. Resolutie: **2 km** (`knmi_harmonie_arome_netherlands`).

**Geen officieel KNMI-product.** KNMI onderschrijft deze app niet. Gebruik is alleen bedoeld voor persoonlijke, niet-commerciële doeleinden.

## Ontwikkeling

Vereisten: Node.js 22+, npm.

```bash
npm ci
npm run dev
```

| Script | Doel |
|--------|------|
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript (`strict`) |
| `npm run test` | Vitest unit tests |
| `npm run test:e2e` | Playwright smoke tests |
| `npm run build` | Productie-build |

## Omgevingsvariabelen

Kopieer `.env.example` naar `.env.local` voor lokaal werk (optioneel tot latere PR’s).

| Variabele | Beschrijving |
|-----------|----------------|
| `KNMI_API_KEY` | **Alleen server-side.** KNMI EDR (stationsmetingen). Eigenaar zet deze in Vercel. Nooit committen. Niet gebruiken voor de regenradar. |
| `KNMI_WMS_API_KEY` | Optioneel, **alleen server-side.** KNMI WMS voor de regenradar (`https://api.dataplatform.knmi.nl/wms/adaguc-server`). Zonder deze variabele valt de radar terug op de anonieme WMS. Dit is een aparte sleutel, niet `KNMI_API_KEY`. Zet hem in Vercel voor Production en Preview. Nooit committen. |
| `OPEN_METEO_API_KEY` | Optioneel. Open-Meteo Customer API-sleutel voor de server weather-route (`/api/weather`). |

## Databron

- Model: `knmi_harmonie_arome_netherlands` (2 km raster, NL), via Open-Meteo.
- Dataset: [KNMI HARMONIE-AROME op het KNMI Data Platform](https://dataplatform.knmi.nl/dataset/harmonie-arome-cy43-p1-1-0).
- API-documentatie: [Open-Meteo KNMI API](https://open-meteo.com/en/docs/knmi-api).

## Roadmap (5 PR’s)

1. **Foundation (deze PR)** — Next.js (App Router), Tailwind, NL-startpagina, footer/bronvermelding, CI (lint, typecheck, unit, e2e).
2. **Server weather route + cache** — Beveiligde server route, caching, nog geen volledige UI.
3. **Locatiezoeker (PDOK) + “nu”-weer** — Plaats kiezen, actueel weer tonen.
4. **48-uurs verwachting + foutstaten** — Uitgebreide forecast en nette error handling.
5. **Dichtstbijzijnde KNMI-station (EDR API)** — `/api/station`, meetwaarden in de UI; `KNMI_API_KEY` alleen server-side in Vercel.

**Fase 2:** regenradar via KNMI WMS (5-minuten neerslag, animatie).

## Vercel

Team: **eagle-inc**. Koppel de GitHub-repo via de Vercel GitHub-integratie als het project nog niet gekoppeld is.

## Licentie

Privé project; niet-commercieel gebruik.