import { describe, expect, it } from "vitest";

import { formatWarningIssuedNl, formatWarningPeriodNl, warningColorLabelNl, warningTypeLabelNl } from "./format";

describe("formatWarningPeriodNl", () => {
  it("uses a single date when onset and expiry share a calendar day in Amsterdam", () => {
    // 17:00Z and 21:00Z on 1 Dec 2026 are 18:00 and 22:00 CET.
    expect(formatWarningPeriodNl("2026-12-01T17:00:00Z", "2026-12-01T21:00:00Z")).toMatch(
      /di 1 dec 18:00 – 22:00/i,
    );
  });

  it("shows both dates when the period crosses midnight in Amsterdam", () => {
    expect(formatWarningPeriodNl("2026-12-01T17:00:00Z", "2026-12-02T05:00:00Z")).toMatch(
      /di 1 dec 18:00 – wo 2 dec 06:00/i,
    );
  });
});

describe("formatWarningIssuedNl", () => {
  it("shows the Amsterdam clock, e.g. uitgegeven 17:00", () => {
    // 16:00Z on 1 Dec 2026 is 17:00 CET.
    expect(formatWarningIssuedNl("2026-12-01T16:00:00Z")).toBe("uitgegeven 17:00");
  });

  it("returns null for an unreadable timestamp", () => {
    expect(formatWarningIssuedNl("niet-een-datum")).toBeNull();
  });
});

describe("warning labels", () => {
  it("uses official Dutch code and type names", () => {
    expect(warningColorLabelNl("yellow")).toBe("Code geel");
    expect(warningColorLabelNl("orange")).toBe("Code oranje");
    expect(warningColorLabelNl("red")).toBe("Code rood");
    expect(warningTypeLabelNl("warning")).toBe("Waarschuwing");
    expect(warningTypeLabelNl("potentially-dangerous-weather")).toBe(
      "Mogelijk gevaarlijk weer",
    );
  });
});
