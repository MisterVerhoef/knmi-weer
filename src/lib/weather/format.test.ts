import { describe, expect, it } from "vitest";

import {
  formatDistanceKmNl,
  formatIntegerNl,
  formatMeasuredClock,
  formatMmNl,
  formatNumberNl,
  formatOneDecimalNl,
  formatPressureHpaNl,
  formatUpdatedClock,
  roundToOneDecimal,
  roundWindSpeedKmh,
  windDirectionToCompass,
  windSpeedToBeaufort,
} from "./format";

describe("windSpeedToBeaufort", () => {
  it("maps km/h to Beaufort", () => {
    expect(windSpeedToBeaufort(0)).toBe(0);
    expect(windSpeedToBeaufort(5)).toBe(1);
    expect(windSpeedToBeaufort(15)).toBe(3);
    expect(windSpeedToBeaufort(50)).toBe(7);
    expect(windSpeedToBeaufort(120)).toBe(12);
  });
});

describe("windDirectionToCompass", () => {
  it("returns Dutch eight-point labels", () => {
    expect(windDirectionToCompass(0)).toBe("N");
    expect(windDirectionToCompass(45)).toBe("NO");
    expect(windDirectionToCompass(90)).toBe("O");
    expect(windDirectionToCompass(180)).toBe("Z");
    expect(windDirectionToCompass(225)).toBe("ZW");
    expect(windDirectionToCompass(315)).toBe("NW");
  });

  it("normalizes negative and large angles", () => {
    expect(windDirectionToCompass(-90)).toBe("W");
    expect(windDirectionToCompass(450)).toBe("O");
  });
});

describe("rounding helpers", () => {
  it("rounds to one decimal", () => {
    expect(roundToOneDecimal(1.24)).toBe(1.2);
    expect(roundToOneDecimal(1.25)).toBe(1.3);
  });

  it("rounds wind speed to whole km/h", () => {
    expect(roundWindSpeedKmh(6.8)).toBe(7);
  });
});

describe("formatUpdatedClock", () => {
  it("extracts hh:mm from ISO local time", () => {
    expect(formatUpdatedClock("2026-11-19T18:30")).toBe("18:30");
  });
});

describe("nl-NL number formatting", () => {
  it("uses decimal comma", () => {
    expect(formatOneDecimalNl(2.4)).toBe("2,4");
    expect(formatNumberNl(1234.5, { maximumFractionDigits: 1 })).toBe("1.234,5");
  });

  it("formats mm with Dutch comma", () => {
    expect(formatMmNl(0.1)).toBe("0,1 mm");
    expect(formatMmNl(2.4)).toBe("2,4 mm");
  });

  it("formats integers", () => {
    expect(formatIntegerNl(18)).toBe("18");
  });

  it("formats distance in km", () => {
    expect(formatDistanceKmNl(11.6)).toBe("12 km");
  });

  it("formats pressure and measured clock", () => {
    expect(formatPressureHpaNl(1013.2)).toBe("1.013,2 hPa");
    expect(formatMeasuredClock("2026-11-19T18:20")).toBe("gemeten 18:20");
  });
});