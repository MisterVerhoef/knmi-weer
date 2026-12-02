# KNMI Weer

Persoonlijke, niet-commerciële weerwebapp voor **Nederland**. De verwachting in het paneel gebruikt Open-Meteo `knmi_seamless`: eerst KNMI **HARMONIE-AROME** (2 km, tot ongeveer 2,5 dag) en daarna ECMWF IFS (tot ongeveer 15 dagen). Modellagen op de kaart blijven op HARMONIE (`knmi_harmonie_arome_netherlands`).

**Geen officieel KNMI-product.** KNMI onderschrijft deze app niet. Gebruik is alleen bedoeld voor persoonlijke, niet-commerciële doeleinden.

## Wat je ziet

De **kaart is het hoofdscherm**: PDOK BRT (grijs) met OSM als fallback, KNMI-regenradar (waarneming en nowcast), stationsmetingen en optionele modellagen.

- **Regenradar** via KNMI WMS: de laatste twee uur (meting) en tot twee uur vooruit (nowcast `radar_forecast_2.0a`), een beeld per vijf minuten, afspelen, Nederlandse mm/u-legenda.
- **Stations** van het KNMI (EDR): temperatuur- of windchips op de kaart, popover en het paneel **Gemeten**. Wind altijd in Beaufort; bij 0 km/u staat er **Windstil** zonder pijl of richting.
- **Verwachting (model)**: grof HARMONIE-temperatuurraster, gekoppeld aan de radartijdbalk.
- **3D**: kantelen en draaien, AHN-terrein (PDOK 3D Tiles) vanaf zoom 9, 3D-gebouwen (PDOK) vanaf zoom 14, hillshade die buiten Nederland uitfadet.
- **Atmosfeer**: wind en temperatuur op hoogte (NL-model 50–300 m, Europe 925–300 hPa). Staat bij een eerste bezoek **uit**; wie de laag aanzet, houdt die aan.
- **Bewolking**: lage, middelhoge of hoge bewolking als optionele laag (standaard uit), met %-legenda en tooltip.
- **Waarschuwingen**: officiële KNMI-codes geel, oranje en rood (en mogelijk gevaarlijk weer) in het paneel en als vlak op de kaart, wanneer er een actuele waarschuwing is.

Op desktop staan Nu, Gemeten en de verwachting in een zijpaneel; op mobiel in een uitklapbare sheet. Panelen zijn inklapbaar. Weerpictogrammen staan naast de temperaturen. Bij de dagrijen staat een rustige grijze spreiding: hoe warmer, kouder, natter of droger het ook kan worden, uit tientallen varianten van het grovere model.

## Ontwikkeling

Vereisten: Node.js 22+, npm.

```bash
npm ci
npm run dev
```

| Script | Doel |
|--------|------|
| `npx eslint src e2e` | ESLint |
| `npm run typecheck` | TypeScript (`strict`) |
| `npm run test` | Vitest unit tests |
| `npm run test:e2e` | Playwright (375 en 1280) |
| `npm run build` | Productie-build |

## Omgevingsvariabelen

Kopieer `.env.example` naar `.env.local` voor lokaal werk. Sleutels nooit committen of naar de client sturen; de eigenaar zet ze in Vercel.

| Variabele | Beschrijving |
|-----------|----------------|
| `KNMI_API_KEY` | **Alleen server-side.** KNMI EDR (stationsmetingen). Niet gebruiken voor de regenradar. |
| `KNMI_WMS_API_KEY` | Optioneel, **alleen server-side.** KNMI WMS voor de regenradar. Zonder deze variabele valt de radar terug op de anonieme WMS. |
| `OPEN_METEO_API_KEY` | Optioneel. Open-Meteo Customer API-sleutel voor de serverroutes (`/api/weather`, modelraster, atmosfeer, bewolking, ensemble). |
| `KNMI_OPENDATA_API_KEY` | Optioneel, **alleen server-side.** KNMI Open Data voor publiekswaarschuwingen. Los van EDR en WMS. Zonder sleutel blijft de kaart rustig. |

## Databronnen

- **HARMONIE-AROME NL (2 km)** via Open-Meteo: actueel weer, de eerste ~2,5 dag van de paneelverwachting, modelraster, atmosfeer op 50–300 m, bewolking. [Documentatie](https://open-meteo.com/en/docs/knmi-api). Dataset: [HARMONIE-AROME op het KNMI Data Platform](https://dataplatform.knmi.nl/dataset/harmonie-arome-cy43-p1-1-0).
- **HARMONIE-AROME Europe (5,5 km)** via Open-Meteo: atmosfeer op drukvlakken (925–300 hPa).
- **ECMWF IFS (9 km)** via Open-Meteo `knmi_seamless`: het vervolg van dezelfde verwachting na ongeveer 2,5 dag, als dagrijen tot ongeveer 15 dagen. [Documentatie](https://open-meteo.com/en/docs/knmi-api).
- **ECMWF IFS 0,25°-ensemble** via de Open-Meteo Ensemble API: spreiding (10e–90e percentiel) bij de dagrijen, alleen server-side en gecached. Geen kaartlaag. [Documentatie](https://open-meteo.com/en/docs/ensemble-api).
- **KNMI EDR**: stationsmetingen (`KNMI_API_KEY`).
- **KNMI WMS / Adaguc**: regenradar en nowcast (`KNMI_WMS_API_KEY` of anoniem).
- **KNMI Open Data**: publiekswaarschuwingen (`KNMI-public-weather-warnings` 1.0, `KNMI_OPENDATA_API_KEY`).
- **PDOK**: BRT-ondergrond, locatiezoek, 3D-terrein (AHN) en 3D-gebouwen.
- **Mapzen** (hillshade, CC BY) voor reliëf buiten de terreinmesh.

## Gebouwd in fases

- **Fase A** — kaart als hoofdscherm (MapLibre), locatiezoek, Nu/Gemeten/verwachting in paneel of sheet, regenradar, nowcast, stations, modelraster.
- **Fase B** — 3D-stand, AHN-terrein, 3D-gebouwen, atmosfeer op hoogte, bewolking.
- **Fase C** — polijstronde (C1), KNMI-publiekswaarschuwingen (C2), langere termijn als één doorlopende lijn via `knmi_seamless` (C3) en ensemble-spreiding bij de dagrijen (C4).
- **Fase D** — polijstronde (D1): uitgiftetijd bij waarschuwingen, luchtiger arcering, sneeuwicoon bij vorst, één windvorm, mini-legenda voor bewolking, en rustiger kaart- en toelichtingstekst.

## Vercel

Team: **eagle-inc**. Koppel de GitHub-repo via de Vercel GitHub-integratie als het project nog niet gekoppeld is.

## Licentie

Privé project; niet-commercieel gebruik.
