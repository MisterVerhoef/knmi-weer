import { describe, expect, it } from "vitest";

import { parseWarningSnapshot } from "./parse";

const AMSTERDAM_POLYGON = {
  type: "Polygon" as const,
  coordinates: [
    [
      [4.6, 52.2],
      [5.2, 52.2],
      [5.2, 52.6],
      [4.6, 52.6],
      [4.6, 52.2],
    ],
  ],
};

function part(overrides: Record<string, unknown> = {}) {
  return {
    part_uuid: "part-1",
    severity: "Moderate",
    color: "yellow",
    area: AMSTERDAM_POLYGON,
    area_description: { nl: "Noord-Holland", en: "North Holland" },
    onset: "2026-12-01T17:00:00Z",
    expires: "2026-12-01T22:00:00Z",
    probability_percentage_range: "60-90",
    status: "active",
    ...overrides,
  };
}

function warningSet(overrides: Record<string, unknown> = {}) {
  return {
    phenomenon: "Wind",
    onset: "2026-12-01T17:00:00Z",
    expires: "2026-12-01T22:00:00Z",
    texts: {
      nl: {
        headline: "Code geel voor windstoten",
        description: "Vanavond zware windstoten.",
        detailed_description: "In het noordwesten tot 90 km/u.",
      },
    },
    warning_type: "warning",
    status: "active",
    operational_status: "Actual",
    warning_set_uuid: "set-1",
    version_dt: "2026-12-01T16:00:00Z",
    parts: [part()],
    ...overrides,
  };
}

function snapshot(warnings: unknown[]) {
  return {
    metadata: {
      schema_version: "1.0",
      generated_at: "2026-12-01T16:05:00Z",
      publication_type: "manual",
    },
    num_warning_sets: warnings.length,
    num_warnings: warnings.length,
    warnings,
  };
}

describe("parseWarningSnapshot", () => {
  it("keeps an Actual, active warning with Dutch copy and geometry", () => {
    const [warning] = parseWarningSnapshot(snapshot([warningSet()]));
    expect(warning).toMatchObject({
      id: "set-1",
      type: "warning",
      phenomenon: "Wind",
      phenomenonNl: "Windstoten",
      headline: "Code geel voor windstoten",
      description: "Vanavond zware windstoten.",
      detailedDescription: "In het noordwesten tot 90 km/u.",
      issuedAt: "2026-12-01T16:00:00Z",
    });
    expect(warning?.parts).toHaveLength(1);
    expect(warning?.parts[0]).toMatchObject({
      color: "yellow",
      areaDescription: "Noord-Holland",
      probabilityRange: "60-90",
    });
    expect(warning?.parts[0]?.geometry?.type).toBe("Polygon");
  });

  it("drops Test, Exercise, System, cancelled and expired sets", () => {
    const parsed = parseWarningSnapshot(
      snapshot([
        warningSet({ operational_status: "Test", warning_set_uuid: "t" }),
        warningSet({ operational_status: "Exercise", warning_set_uuid: "e" }),
        warningSet({ operational_status: "System", warning_set_uuid: "s" }),
        warningSet({ status: "cancelled", warning_set_uuid: "c" }),
        warningSet({ status: "expired", warning_set_uuid: "x" }),
      ]),
    );
    expect(parsed).toEqual([]);
  });

  it("drops records from before the 2 november 2026 testdata cutoff", () => {
    const parsed = parseWarningSnapshot(
      snapshot([
        warningSet({
          version_dt: "2026-11-01T12:00:00Z",
          onset: "2026-11-01T18:00:00Z",
        }),
      ]),
    );
    expect(parsed).toEqual([]);
  });

  it("treats an empty warnings array as a valid quiet state", () => {
    expect(parseWarningSnapshot(snapshot([]))).toEqual([]);
  });

  it("accepts area description with a space in the field name", () => {
    const [warning] = parseWarningSnapshot(
      snapshot([
        warningSet({
          parts: [part({ area_description: undefined, "area description": { nl: "delen van Friesland" } })],
        }),
      ]),
    );
    expect(warning?.parts[0]?.areaDescription).toBe("delen van Friesland");
  });

  it("keeps potentially dangerous weather and sorts red before yellow", () => {
    const parsed = parseWarningSnapshot(
      snapshot([
        warningSet({
          warning_set_uuid: "y",
          warning_type: "potentially-dangerous-weather",
          parts: [part({ color: "yellow", severity: "Moderate" })],
        }),
        warningSet({
          warning_set_uuid: "r",
          warning_type: "warning",
          parts: [part({ color: "red", severity: "Extreme", part_uuid: "p-red" })],
        }),
      ]),
    );
    expect(parsed.map((item) => item.id)).toEqual(["r", "y"]);
    expect(parsed[1]?.type).toBe("potentially-dangerous-weather");
  });

  it("preserves a non-rectangular area Polygon unchanged instead of a bounding box", () => {
    const triangle = {
      type: "Polygon" as const,
      coordinates: [
        [
          [4.6, 52.2],
          [5.4, 52.3],
          [4.9, 53.0],
          [4.6, 52.2],
        ],
      ],
    };
    const [warning] = parseWarningSnapshot(
      snapshot([warningSet({ parts: [part({ area: triangle })] })]),
    );
    expect(warning?.parts[0]?.geometry).toEqual(triangle);
  });

  it("preserves a MultiPolygon area unchanged (province plus island)", () => {
    const multiPolygon = {
      type: "MultiPolygon" as const,
      coordinates: [
        [
          [
            [4.74, 52.97],
            [4.56, 52.46],
            [4.47, 52.36],
            [5.05, 52.3],
            [5.33, 52.25],
            [5.04, 52.93],
            [4.74, 52.97],
          ],
        ],
        [
          [
            [4.78, 53.0],
            [4.94, 53.08],
            [4.8, 53.18],
            [4.69, 53.1],
            [4.78, 53.0],
          ],
        ],
      ],
    };
    const [warning] = parseWarningSnapshot(
      snapshot([warningSet({ parts: [part({ area: multiPolygon })] })]),
    );
    expect(warning?.parts[0]?.geometry).toEqual(multiPolygon);
  });

  it("falls back to the geometry field when area is absent", () => {
    const geometryOnly = {
      type: "Polygon" as const,
      coordinates: [
        [
          [4.6, 52.2],
          [5.2, 52.2],
          [5.2, 52.6],
          [4.6, 52.6],
          [4.6, 52.2],
        ],
      ],
    };
    const [warning] = parseWarningSnapshot(
      snapshot([
        warningSet({ parts: [part({ area: undefined, geometry: geometryOnly })] }),
      ]),
    );
    expect(warning?.parts[0]?.geometry).toEqual(geometryOnly);
  });

  it("prefers the area field over geometry when both are present", () => {
    const other = {
      type: "Polygon" as const,
      coordinates: [
        [
          [3.0, 51.0],
          [7.0, 51.0],
          [7.0, 54.0],
          [3.0, 54.0],
          [3.0, 51.0],
        ],
      ],
    };
    const [warning] = parseWarningSnapshot(
      snapshot([warningSet({ parts: [part({ geometry: other })] })]),
    );
    expect(warning?.parts[0]?.geometry).toEqual(AMSTERDAM_POLYGON);
  });

  it("drops cancelled parts but keeps the active ones", () => {
    const [warning] = parseWarningSnapshot(
      snapshot([
        warningSet({
          parts: [
            part({ part_uuid: "gone", status: "cancelled" }),
            part({ part_uuid: "keep", color: "orange", severity: "Severe" }),
          ],
        }),
      ]),
    );
    expect(warning?.parts.map((item) => item.id)).toEqual(["keep"]);
    expect(warning?.parts[0]?.color).toBe("orange");
  });
});
