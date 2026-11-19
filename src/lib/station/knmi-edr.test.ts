import { describe, expect, it } from "vitest";

import { StationUpstreamError } from "./errors";
import { parseStationCoverage } from "./parse";

describe("StationUpstreamError", () => {
  it("carries typed error codes", () => {
    const error = new StationUpstreamError("upstream_error", 502);
    expect(error.code).toBe("upstream_error");
    expect(error.httpStatus).toBe(502);
  });
});

describe("parseStationCoverage error mapping", () => {
  it("throws when no usable values exist", () => {
    expect(() =>
      parseStationCoverage({
        domain: { axes: { t: { values: ["2026-11-19T18:00:00Z"] } } },
        ranges: { ta: { values: [null], axisNames: ["t"] } },
      }),
    ).toThrow(StationUpstreamError);
  });
});