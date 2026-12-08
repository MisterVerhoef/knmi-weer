import { describe, expect, it } from "vitest";

import {
  formatAmsterdamClock,
  formatAmsterdamDayClockNl,
  formatDistanceKmNl,
  formatIntegerNl,
  formatMeasuredClock,
  formatMeasuredSubtitle,
  formatMmNl,
  formatNumberNl,
  formatObservationAgeNl,
  formatOneDecimalNl,
  formatPressureHpaNl,
  formatUpdatedClock,
  roundToOneDecimal,
  roundWindSpeedKmh,
  windArrowTowardsDeg,
  windDirectionToCompass,
  windSpeedToBeaufort,
  beaufortDescriptionNl,
  formatBeaufortLongNl,
  formatBeaufortNl,
  isWindstil,
  formatWindForceNl,
  formatWindForceShortNl,
  formatModelHourNl,
  formatTempIntegerNl,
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

describe("windArrowTowardsDeg", () => {
  it("flips the meteorological 'from' bearing to the 'towards' bearing", () => {
    // 270° = from the west: the arrow points east (90°, →).
    expect(windArrowTowardsDeg(270)).toBe(90);
    expect(windDirectionToCompass(270)).toBe("W");
    // 225° = from the southwest (ZW): the arrow points northeast (45°, ↗).
    expect(windArrowTowardsDeg(225)).toBe(45);
    expect(windDirectionToCompass(225)).toBe("ZW");
    expect(windArrowTowardsDeg(0)).toBe(180);
    expect(windArrowTowardsDeg(90)).toBe(270);
    expect(windArrowTowardsDeg(180)).toBe(0);
    expect(windArrowTowardsDeg(315)).toBe(135);
  });

  it("normalizes negative and large angles into [0, 360)", () => {
    expect(windArrowTowardsDeg(-90)).toBe(90);
    expect(windArrowTowardsDeg(450)).toBe(270);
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

  it("formats pressure", () => {
    expect(formatPressureHpaNl(1013.2)).toBe("1.013,2 hPa");
  });

  it("never shows a minus sign on rounded zero (Math.round(-0.4) is -0)", () => {
    expect(formatIntegerNl(-0.2)).toBe("0");
    expect(formatIntegerNl(-0.4)).toBe("0");
    expect(formatIntegerNl(-0)).toBe("0");
    expect(formatOneDecimalNl(-0.04)).toBe("0,0");
  });
});

describe("formatTempIntegerNl", () => {
  it("formats integer degrees", () => {
    expect(formatTempIntegerNl(11.4)).toBe("11°");
    expect(formatTempIntegerNl(-2.2)).toBe("-2°");
  });

  it("never shows \"-0°\" for values that round to zero", () => {
    expect(formatTempIntegerNl(-0.4)).toBe("0°");
    expect(formatTempIntegerNl(-0)).toBe("0°");
  });

  it("formats a min/max day-row string without \"-0°\"", () => {
    expect(
      `${formatTempIntegerNl(-2.2)} / ${formatTempIntegerNl(-0.2)}`,
    ).toBe("-2° / 0°");
  });
});

describe("formatAmsterdamClock", () => {
  it("converts UTC to Amsterdam time in winter (CET)", () => {
    expect(formatAmsterdamClock("2026-11-19T18:20:00Z")).toBe("19:20");
  });

  it("converts UTC to Amsterdam time in summer (CEST)", () => {
    expect(formatAmsterdamClock("2026-07-19T18:20:00Z")).toBe("20:20");
  });

  it("formats measured clock from UTC", () => {
    expect(formatMeasuredClock("2026-11-19T18:20:00Z")).toBe("gemeten 19:20");
  });
});

describe("formatAmsterdamDayClockNl", () => {
  it("formatteert datum en klok in Europe/Amsterdam (winter)", () => {
    expect(formatAmsterdamDayClockNl("2026-12-08T09:45:00Z")).toBe("di 8 dec · 10:45");
  });

  it("formatteert zomerzeit correct (CEST)", () => {
    expect(formatAmsterdamDayClockNl("2026-07-19T18:20:00Z")).toBe("zo 19 jul · 20:20");
  });

  it("geeft een streepje bij een ongeldige tijd", () => {
    expect(formatAmsterdamDayClockNl("geen-datum")).toBe("—");
  });
});

describe("formatObservationAgeNl", () => {
  const now = new Date("2026-11-19T18:00:00Z");

  it("returns null when fresh", () => {
    expect(formatObservationAgeNl("2026-11-19T17:40:00Z", now)).toBeNull();
  });

  it("returns minutes when moderately stale", () => {
    expect(formatObservationAgeNl("2026-11-19T17:20:00Z", now)).toBe(
      "40 min geleden",
    );
  });

  it("returns hours when very stale", () => {
    expect(formatMeasuredSubtitle("2026-11-19T16:00:00Z", now)).toEqual({
      text: "gemeten 17:00 · 2 uur geleden",
      isStale: true,
    });
  });
});
describe("Beaufort-weergave", () => {
  it("volgt de standaardgrenzen op afgeronde km/u", () => {
    expect(windSpeedToBeaufort(0.4)).toBe(0);
    expect(windSpeedToBeaufort(5.4)).toBe(1);
    expect(windSpeedToBeaufort(5.6)).toBe(2);
    expect(windSpeedToBeaufort(19)).toBe(3);
    expect(windSpeedToBeaufort(20)).toBe(4);
    expect(windSpeedToBeaufort(117)).toBe(11);
    expect(windSpeedToBeaufort(118)).toBe(12);
  });
  it("geeft de Nederlandse omschrijving", () => {
    expect(beaufortDescriptionNl(0)).toBe("windstil");
    expect(beaufortDescriptionNl(4)).toBe("matig");
    expect(beaufortDescriptionNl(5)).toBe("vrij krachtig");
    expect(beaufortDescriptionNl(12)).toBe("orkaan");
  });
  it("formatteert kort en lang", () => {
    expect(formatBeaufortNl(25)).toBe("Bft 4");
    expect(formatBeaufortLongNl(25)).toBe("Bft 4 (matig)");
  });

  it("toont Windstil zonder richting bij 0 km/u", () => {
    expect(isWindstil(0)).toBe(true);
    expect(isWindstil(0.4)).toBe(true);
    expect(isWindstil(1)).toBe(false);
    expect(formatWindForceNl(0)).toBe("Windstil");
    expect(formatWindForceShortNl(0.4)).toBe("Windstil");
    expect(formatWindForceNl(25)).toBe("Bft 4 (matig)");
    expect(formatWindForceShortNl(25)).toBe("Bft 4");
  });
});

describe("formatModelHourNl", () => {
  it("labelt een modeluur, niet als tijd op de radarbalk", () => {
    expect(formatModelHourNl("2026-12-01T13:00:00.000Z")).toBe("model 14:00");
  });
});

import { formatForecastDayNl } from "./format";

describe("formatForecastDayNl", () => {
  it("formats a compact Dutch date without dots", () => {
    const label = formatForecastDayNl("2026-12-04");
    expect(label.toLowerCase()).toContain("4");
    expect(label.toLowerCase()).toContain("dec");
    expect(label).not.toContain(".");
  });

  it("returns the raw key for an invalid date", () => {
    expect(formatForecastDayNl("niet-een-datum")).toBe("niet-een-datum");
  });
});
