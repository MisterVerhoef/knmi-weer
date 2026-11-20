import { describe, expect, it } from "vitest";

import {
  buildForecastTimes,
  forecastCacheKey,
  forecastLeadMinutes,
  isValidForecastRequest,
  parseForecastDimensions,
} from "./forecast";

const CAPABILITIES_SNIPPET = `
<WMS_Capabilities version="1.1.1">
  <Capability>
    <Layer>
      <Title>KNMI</Title>
      <Layer>
        <Name>precipitation_real_time</Name>
        <Title>Real-time precipitation</Title>
        <Dimension name="time" units="ISO8601">2026-11-20T06:10:00Z/2026-11-20T10:10:00Z/PT5M</Dimension>
      </Layer>
      <Layer>
        <Name>precipitation_nowcast</Name>
        <Title>Precipitation nowcast</Title>
        <SRS>EPSG:4326</SRS>
        <LatLonBoundingBox minx="0" miny="48.8953" maxx="10.8564" maxy="55.9736" />
        <Dimension name="time" units="ISO8601">2026-11-13T10:15:00Z/2026-11-20T12:10:00Z/PT5M</Dimension>
        <Dimension name="reference_time" units="ISO8601" default="2026-11-20T10:10:00Z" multipleValues="0" nearestValue="0">2026-11-20T00:00:00Z/2026-11-20T10:10:00Z/PT5M</Dimension>
        <Style>
          <Name>rainrate-blue-to-purple/shaded</Name>
        </Style>
      </Layer>
    </Layer>
  </Capability>
</WMS_Capabilities>
`;

describe("parseForecastDimensions", () => {
  it("leest reference_time en time dimensies van de nowcast-laag", () => {
    const dims = parseForecastDimensions(CAPABILITIES_SNIPPET);
    expect(dims).not.toBeNull();
    expect(dims?.referenceTimeDefault).toBe("2026-11-20T10:10:00Z");
    expect(dims?.referenceTimeEnd).toBe("2026-11-20T10:10:00Z");
    expect(dims?.timeEnd).toBe("2026-11-20T12:10:00Z");
  });

  it("valt terug op het eind van reference_time zonder default-attribuut", () => {
    const xml = CAPABILITIES_SNIPPET.replace(
      ' default="2026-11-20T10:10:00Z"',
      "",
    );
    const dims = parseForecastDimensions(xml);
    expect(dims?.referenceTimeDefault).toBe("2026-11-20T10:10:00Z");
  });

  it("geeft null als de laag ontbreekt", () => {
    expect(parseForecastDimensions("<WMS_Capabilities></WMS_Capabilities>")).toBeNull();
  });

  it("geeft null als een dimensie ontbreekt", () => {
    const xml = CAPABILITIES_SNIPPET.replace(
      /<Dimension name="reference_time"[^>]*>[^<]*<\/Dimension>/,
      "",
    );
    expect(parseForecastDimensions(xml)).toBeNull();
  });
});

describe("buildForecastTimes", () => {
  it("geeft 25 tijden van R t/m R+120 in stappen van 5 minuten", () => {
    const times = buildForecastTimes("2026-11-20T10:10:00Z");
    expect(times).toHaveLength(25);
    expect(times[0]).toBe("2026-11-20T10:10:00Z");
    expect(times[1]).toBe("2026-11-20T10:15:00Z");
    expect(times[24]).toBe("2026-11-20T12:10:00Z");
    for (const t of times) {
      expect(t).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    }
  });

  it("geeft lege lijst bij ongeldige reference", () => {
    expect(buildForecastTimes("geen-datum")).toEqual([]);
  });
});

describe("isValidForecastRequest", () => {
  const now = new Date("2026-11-20T10:30:00.000Z");
  const reference = "2026-11-20T10:10:00Z";

  it("accepteert k=0 (time gelijk aan reference)", () => {
    expect(isValidForecastRequest(reference, reference, now)).toBe(true);
  });

  it("accepteert k=24 (R+120 min)", () => {
    expect(isValidForecastRequest(reference, "2026-11-20T12:10:00Z", now)).toBe(true);
  });

  it("weigert k=25 (R+125 min)", () => {
    expect(isValidForecastRequest(reference, "2026-11-20T12:15:00Z", now)).toBe(false);
  });

  it("weigert tijd vóór de reference", () => {
    expect(isValidForecastRequest(reference, "2026-11-20T10:05:00Z", now)).toBe(false);
  });

  it("weigert off-grid en verkeerd formaat", () => {
    expect(isValidForecastRequest(reference, "2026-11-20T10:12:00Z", now)).toBe(false);
    expect(isValidForecastRequest(reference, "2026-11-20T11:10:00+01:00", now)).toBe(false);
    expect(isValidForecastRequest("2026-11-20T10:10:00.000Z", "2026-11-20T10:15:00Z", now)).toBe(false);
    expect(isValidForecastRequest(reference, "niet-iso", now)).toBe(false);
  });

  it("weigert een reference meer dan 10 minuten in de toekomst", () => {
    const futureRef = "2026-11-20T10:45:00Z";
    expect(isValidForecastRequest(futureRef, "2026-11-20T10:45:00Z", now)).toBe(false);
  });

  it("accepteert een reference tot 10 minuten in de toekomst", () => {
    const soonRef = "2026-11-20T10:40:00Z";
    expect(isValidForecastRequest(soonRef, "2026-11-20T10:40:00Z", now)).toBe(true);
  });

  it("weigert een reference ouder dan 3 uur", () => {
    const staleRef = "2026-11-20T07:25:00Z";
    expect(isValidForecastRequest(staleRef, "2026-11-20T07:30:00Z", now)).toBe(false);
  });

  it("accepteert een reference precies 3 uur oud", () => {
    const edgeRef = "2026-11-20T07:30:00Z";
    expect(isValidForecastRequest(edgeRef, "2026-11-20T07:35:00Z", now)).toBe(true);
  });
});

describe("forecastLeadMinutes", () => {
  it("berekent het lead in minuten", () => {
    expect(forecastLeadMinutes("2026-11-20T10:10:00Z", "2026-11-20T10:45:00Z")).toBe(35);
    expect(forecastLeadMinutes("2026-11-20T10:10:00Z", "2026-11-20T10:10:00Z")).toBe(0);
  });
});

describe("forecastCacheKey", () => {
  it("is colon-vrij en begint met fc_", () => {
    const key = forecastCacheKey("2026-11-20T10:10:00Z", "2026-11-20T10:45:00Z");
    expect(key).toBe("fc_2026-11-20T10_10_00Z_2026-11-20T10_45_00Z");
    expect(key).not.toContain(":");
  });
});
