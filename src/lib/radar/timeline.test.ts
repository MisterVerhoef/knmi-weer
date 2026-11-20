import { describe, expect, it } from "vitest";

import { buildForecastTimes } from "./forecast";
import {
  buildRadarTimeline,
  formatTimelineAriaValuetext,
  formatTimelineLabel,
  nowIndexOf,
  type RadarTimelineEntry,
} from "./timeline";

const OBSERVATIONS = [
  "2026-11-20T09:50:00Z",
  "2026-11-20T09:55:00Z",
  "2026-11-20T10:00:00Z",
];

const FORECAST = {
  referenceTime: "2026-11-20T10:10:00Z",
  times: buildForecastTimes("2026-11-20T10:10:00Z"),
};

describe("buildRadarTimeline", () => {
  it("zet observaties eerst en forecast erachter", () => {
    const timeline = buildRadarTimeline(OBSERVATIONS, FORECAST);
    expect(timeline.slice(0, 3).map((e) => e.phase)).toEqual([
      "observation",
      "observation",
      "observation",
    ]);
    expect(timeline[0]).toEqual({
      time: "2026-11-20T09:50:00Z",
      phase: "observation",
      leadMinutes: null,
      reference: null,
    });
    const forecastEntries = timeline.slice(3);
    expect(forecastEntries.length).toBe(24); // +5 t/m +120 min; +0 wordt overgeslagen
    expect(forecastEntries.every((e) => e.phase === "forecast")).toBe(true);
    expect(forecastEntries[0].time).toBe("2026-11-20T10:15:00Z");
    expect(forecastEntries[0].leadMinutes).toBe(5);
    expect(forecastEntries[0].reference).toBe("2026-11-20T10:10:00Z");
    expect(forecastEntries[23].time).toBe("2026-11-20T12:10:00Z");
    expect(forecastEntries[23].leadMinutes).toBe(120);
  });

  it("slaat de +0-stap over als die de laatste observatie dupliceert", () => {
    const forecast = {
      referenceTime: "2026-11-20T10:00:00Z",
      times: buildForecastTimes("2026-11-20T10:00:00Z"),
    };
    const timeline = buildRadarTimeline(OBSERVATIONS, forecast);
    const forecastEntries = timeline.filter((e) => e.phase === "forecast");
    expect(forecastEntries[0].time).toBe("2026-11-20T10:05:00Z");
    expect(forecastEntries[0].leadMinutes).toBe(5);
  });

  it("slaat forecaststappen t/m de laatste observatietijd over", () => {
    const observations = [
      "2026-11-20T09:50:00Z",
      "2026-11-20T10:30:00Z",
    ];
    const forecast = {
      referenceTime: "2026-11-20T10:00:00Z",
      times: buildForecastTimes("2026-11-20T10:00:00Z"),
    };
    const timeline = buildRadarTimeline(observations, forecast);
    const forecastEntries = timeline.filter((e) => e.phase === "forecast");
    expect(forecastEntries[0].time).toBe("2026-11-20T10:35:00Z");
    expect(forecastEntries).toHaveLength(18); // 10:35 t/m 12:00
  });

  it("geeft alleen observaties als forecast null is", () => {
    const timeline = buildRadarTimeline(OBSERVATIONS, null);
    expect(timeline).toHaveLength(3);
    expect(timeline.every((e) => e.phase === "observation")).toBe(true);
  });
});

describe("nowIndexOf", () => {
  it("geeft de index van de laatste observatie", () => {
    const timeline = buildRadarTimeline(OBSERVATIONS, FORECAST);
    expect(nowIndexOf(timeline)).toBe(2);
  });

  it("geeft -1 zonder observaties", () => {
    expect(nowIndexOf([])).toBe(-1);
  });
});

describe("formatTimelineLabel", () => {
  it("formatteert observaties met klok en leeftijd", () => {
    const now = new Date("2026-11-20T10:00:00.000Z");
    const entry: RadarTimelineEntry = {
      time: "2026-11-20T10:00:00Z",
      phase: "observation",
      leadMinutes: null,
      reference: null,
    };
    // november = CET (UTC+1)
    expect(formatTimelineLabel(entry, now)).toBe("11:00 · nu");
  });

  it("formatteert observaties met leeftijd in minuten", () => {
    const now = new Date("2026-11-20T10:35:00.000Z");
    const entry: RadarTimelineEntry = {
      time: "2026-11-20T09:35:00Z",
      phase: "observation",
      leadMinutes: null,
      reference: null,
    };
    expect(formatTimelineLabel(entry, now)).toBe("10:35 · 60 min geleden");
  });

  it("formatteert forecast met +lead min (verwachting) in wintertijd", () => {
    const entry: RadarTimelineEntry = {
      time: "2026-11-20T10:45:00Z",
      phase: "forecast",
      leadMinutes: 35,
      reference: "2026-11-20T10:10:00Z",
    };
    // 10:45Z = 11:45 CET
    expect(formatTimelineLabel(entry)).toBe("11:45 · +35 min (verwachting)");
  });

  it("formatteert forecast in zomertijd (Amsterdam UTC+2)", () => {
    const entry: RadarTimelineEntry = {
      time: "2026-07-15T12:40:00Z",
      phase: "forecast",
      leadMinutes: 35,
      reference: "2026-07-15T12:05:00Z",
    };
    // 12:40Z = 14:40 CEST
    expect(formatTimelineLabel(entry)).toBe("14:40 · +35 min (verwachting)");
  });
});

describe("formatTimelineAriaValuetext", () => {
  it("bevat label en beeldnummer", () => {
    const entry: RadarTimelineEntry = {
      time: "2026-11-20T10:45:00Z",
      phase: "forecast",
      leadMinutes: 35,
      reference: "2026-11-20T10:10:00Z",
    };
    expect(formatTimelineAriaValuetext(entry, 1, 27)).toBe(
      "11:45 · +35 min (verwachting), beeld 2 van 27",
    );
  });
});
