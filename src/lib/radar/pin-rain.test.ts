import { describe, expect, it } from "vitest";

import { RADAR_NL_BBOX } from "./constants";
import {
  classifyRadarPixel,
  RAIN_BUCKETS,
  radarPixelForLonLat,
  summarizePinRain,
  type PinRainTimelineEntry,
} from "./pin-rain";

function hexRgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

describe("RAIN_BUCKETS", () => {
  it("heeft 9 KNMI-klassen met Nederlandse labels", () => {
    expect(RAIN_BUCKETS.map((bucket) => bucket.label)).toEqual([
      "0–0,2 mm/u",
      "0,2–0,5 mm/u",
      "0,5–1 mm/u",
      "1–2 mm/u",
      "2–5 mm/u",
      "5–10 mm/u",
      "10–20 mm/u",
      "20–40 mm/u",
      ">40 mm/u",
    ]);
    expect(RAIN_BUCKETS).toHaveLength(9);
  });
});

describe("classifyRadarPixel", () => {
  it("kent exacte palettekleuren toe aan de juiste bucket", () => {
    RAIN_BUCKETS.forEach((bucket, index) => {
      const [r, g, b] = hexRgb(bucket.color);
      expect(classifyRadarPixel(r, g, b, 255)).toBe(index);
    });
  });

  it("herkent een kleur dichtbij een palettekleur", () => {
    // #1da9f4 + kleine afwijking (kwadraatsom 300 < 60²)
    expect(classifyRadarPixel(39, 159, 234, 255)).toBe(1);
  });

  it("geeft null voor transparante pixels (a < 40)", () => {
    expect(classifyRadarPixel(29, 169, 244, 39)).toBeNull();
    expect(classifyRadarPixel(0, 0, 0, 0)).toBeNull();
    // a = 40 is net niet transparant
    expect(classifyRadarPixel(29, 169, 244, 40)).toBe(1);
  });

  it("geeft unknown voor een kleur ver van het palette", () => {
    expect(classifyRadarPixel(255, 255, 255, 255)).toBe("unknown");
    expect(classifyRadarPixel(0, 0, 0, 255)).toBe("unknown");
  });
});

describe("radarPixelForLonLat", () => {
  const WIDTH = 768;
  const HEIGHT = 768;

  function expectedPixel(lon: number, lat: number) {
    const mercY = (latDeg: number) => {
      const phi = (latDeg * Math.PI) / 180;
      return Math.log(Math.tan(Math.PI / 4 + phi / 2));
    };
    return {
      x: ((lon - RADAR_NL_BBOX.minLon) / (RADAR_NL_BBOX.maxLon - RADAR_NL_BBOX.minLon)) * WIDTH,
      y:
        ((mercY(RADAR_NL_BBOX.maxLat) - mercY(lat)) /
          (mercY(RADAR_NL_BBOX.maxLat) - mercY(RADAR_NL_BBOX.minLat))) * HEIGHT,
    };
  }

  it("map Amsterdam (52.3676, 4.9041) op de mercatorpositie in een 768×768 frame", () => {
    const pixel = radarPixelForLonLat(4.9041, 52.3676, WIDTH, HEIGHT, RADAR_NL_BBOX);
    const expected = expectedPixel(4.9041, 52.3676);
    expect(pixel).not.toBeNull();
    expect(Math.abs(pixel!.x - expected.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(pixel!.y - expected.y)).toBeLessThanOrEqual(1);
  });

  it("klempt naar de rand van de afbeelding", () => {
    const corner = radarPixelForLonLat(
      RADAR_NL_BBOX.minLon,
      RADAR_NL_BBOX.maxLat,
      WIDTH,
      HEIGHT,
      RADAR_NL_BBOX,
    );
    expect(corner).toEqual({ x: 0, y: 0 });
  });

  it("geeft null buiten de bbox", () => {
    expect(radarPixelForLonLat(11.5, 52.3, WIDTH, HEIGHT, RADAR_NL_BBOX)).toBeNull();
    expect(radarPixelForLonLat(4.9, 47.0, WIDTH, HEIGHT, RADAR_NL_BBOX)).toBeNull();
    expect(radarPixelForLonLat(4.9, 56.5, WIDTH, HEIGHT, RADAR_NL_BBOX)).toBeNull();
  });
});

describe("summarizePinRain", () => {
  const NOW_MS = Date.parse("2026-11-20T10:00:00Z");
  const at = (minutesFromNow: number) =>
    new Date(NOW_MS + minutesFromNow * 60_000).toISOString();

  function entries(
    buckets: (number | null | "unknown" | undefined)[],
    phases: ("observation" | "forecast")[] = buckets.map(() => "observation"),
  ): PinRainTimelineEntry[] {
    return buckets.map((bucket, i) => ({
      time: at((i - 2) * 5), // nowIndex = 2
      phase: phases[i],
      bucket,
    }));
  }

  it("now is de bucket op nowIndex; undefined wordt unknown", () => {
    expect(summarizePinRain(entries([null, 3, 2]), 2, NOW_MS).now).toBe(2);
    expect(summarizePinRain(entries([null, 3, undefined]), 2, NOW_MS).now).toBe("unknown");
    expect(summarizePinRain(entries([null, 3, null]), 2, NOW_MS).now).toBeNull();
  });

  it("headline is null zolang niet alle forecastframes na now sampled zijn", () => {
    const list = entries([null, 2, 2, 2, undefined], [
      "observation",
      "observation",
      "observation",
      "forecast",
      "forecast",
    ]);
    const result = summarizePinRain(list, 2, NOW_MS);
    expect(result.now).toBe(2);
    expect(result.headline).toBeNull();
  });

  it("regen nu, later droog: «Regen stopt over ongeveer …»", () => {
    const list = entries([2, 2, 2, null, null], [
      "observation",
      "observation",
      "observation",
      "forecast",
      "forecast",
    ]);
    expect(summarizePinRain(list, 2, NOW_MS).headline).toBe(
      "Regen stopt over ongeveer 5 min",
    );
  });

  it("regen nu, nooit droog: «Het blijft voorlopig regenen»", () => {
    const list = entries([2, 2, 2, 4, 1], [
      "observation",
      "observation",
      "observation",
      "forecast",
      "forecast",
    ]);
    expect(summarizePinRain(list, 2, NOW_MS).headline).toBe("Het blijft voorlopig regenen");
  });

  it("droog nu, later regen: «Regen verwacht over ongeveer …»", () => {
    const list = entries([null, null, null, 3, null], [
      "observation",
      "observation",
      "observation",
      "forecast",
      "forecast",
    ]);
    expect(summarizePinRain(list, 2, NOW_MS).headline).toBe(
      "Regen verwacht over ongeveer 5 min",
    );
  });

  it("droog nu, nooit regen: «Geen regen verwacht»", () => {
    const list = entries([null, null, null, null, null], [
      "observation",
      "observation",
      "observation",
      "forecast",
      "forecast",
    ]);
    expect(summarizePinRain(list, 2, NOW_MS).headline).toBe("Geen regen verwacht");
  });

  it("unknown-buckets tellen als droog voor de headline", () => {
    const list = entries(["unknown", "unknown", "unknown", "unknown"], [
      "observation",
      "observation",
      "observation",
      "forecast",
    ]);
    const result = summarizePinRain(list, 2, NOW_MS);
    expect(result.now).toBe("unknown");
    expect(result.headline).toBe("Geen regen verwacht");
  });

  it("rondt de lead time af op 5 minuten onder 55 minuten", () => {
    const mk = (leadMin: number) =>
      entries([null, null, null, 1], [
        "observation",
        "observation",
        "observation",
        "forecast",
      ]).map((entry, i) => (i === 3 ? { ...entry, time: at(leadMin) } : entry));
    expect(summarizePinRain(mk(3), 2, NOW_MS).headline).toBe(
      "Regen verwacht over ongeveer 5 min",
    );
    expect(summarizePinRain(mk(25), 2, NOW_MS).headline).toBe(
      "Regen verwacht over ongeveer 25 min",
    );
    expect(summarizePinRain(mk(52), 2, NOW_MS).headline).toBe(
      "Regen verwacht over ongeveer 50 min",
    );
  });

  it("rondt 55 minuten en meer af op het dichtstbijzijnde half uur", () => {
    const mk = (leadMin: number) =>
      entries([null, null, null, 1], [
        "observation",
        "observation",
        "observation",
        "forecast",
      ]).map((entry, i) => (i === 3 ? { ...entry, time: at(leadMin) } : entry));
    expect(summarizePinRain(mk(70), 2, NOW_MS).headline).toBe(
      "Regen verwacht over ongeveer 1 uur",
    );
    expect(summarizePinRain(mk(80), 2, NOW_MS).headline).toBe(
      "Regen verwacht over ongeveer 1,5 uur",
    );
    expect(summarizePinRain(mk(120), 2, NOW_MS).headline).toBe(
      "Regen verwacht over ongeveer 2 uur",
    );
  });

  it("meet de lead time vanaf entries[nowIndex].time, niet de wall clock", () => {
    // Wall clock (nowMs) is hours later; the headline must still use the
    // timeline times: rain 10 min after the now frame.
    const list = entries([null, null, null, 1], [
      "observation",
      "observation",
      "observation",
      "forecast",
    ]);
    const lateNowMs = NOW_MS + 3 * 60 * 60_000;
    expect(summarizePinRain(list, 2, lateNowMs).headline).toBe(
      "Regen verwacht over ongeveer 5 min",
    );
  });

  it("lege timeline: now unknown, headline null", () => {
    expect(summarizePinRain([], 0, NOW_MS)).toEqual({ now: "unknown", headline: null });
  });
});
