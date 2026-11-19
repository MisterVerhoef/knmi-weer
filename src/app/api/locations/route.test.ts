import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/locations/pdok", () => ({
  getLocationSuggestions: vi.fn(),
  lookupLocation: vi.fn(),
}));

import {
  getLocationSuggestions,
  lookupLocation,
} from "@/lib/locations/pdok";
import { LocationUpstreamError } from "@/lib/locations/errors";

import { GET } from "./route";

describe("GET /api/locations", () => {
  beforeEach(() => {
    vi.mocked(getLocationSuggestions).mockReset();
    vi.mocked(lookupLocation).mockReset();
  });

  it("returns 400 when neither q nor id is provided", async () => {
    const response = await GET(new Request("http://localhost/api/locations"));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "invalid_params" },
    });
  });

  it("returns 400 when q is too short", async () => {
    const response = await GET(
      new Request("http://localhost/api/locations?q=a"),
    );
    expect(response.status).toBe(400);
  });

  it("returns 400 when both q and id are provided", async () => {
    const response = await GET(
      new Request("http://localhost/api/locations?q=ams&id=wpl-1"),
    );
    expect(response.status).toBe(400);
  });

  it("returns suggestions with cache headers", async () => {
    vi.mocked(getLocationSuggestions).mockResolvedValue([
      {
        id: "wpl-1",
        label: "Amsterdam, Amsterdam, Noord-Holland",
        name: "Amsterdam",
        subtitle: "Amsterdam, Noord-Holland",
        type: "woonplaats",
      },
    ]);

    const response = await GET(
      new Request("http://localhost/api/locations?q=amster"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=300");
    await expect(response.json()).resolves.toEqual({
      results: [
        {
          id: "wpl-1",
          label: "Amsterdam, Amsterdam, Noord-Holland",
          name: "Amsterdam",
          subtitle: "Amsterdam, Noord-Holland",
          type: "woonplaats",
        },
      ],
    });
  });

  it("returns lookup result", async () => {
    vi.mocked(lookupLocation).mockResolvedValue({
      id: "wpl-1",
      name: "Amsterdam",
      label: "Amsterdam, Amsterdam, Noord-Holland",
      latitude: 52.37,
      longitude: 4.9,
    });

    const response = await GET(
      new Request("http://localhost/api/locations?id=wpl-1"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      location: { name: "Amsterdam", latitude: 52.37 },
    });
  });

  it("maps upstream not_found to 404", async () => {
    vi.mocked(lookupLocation).mockRejectedValue(
      new LocationUpstreamError("not_found", 404),
    );

    const response = await GET(
      new Request("http://localhost/api/locations?id=missing"),
    );
    expect(response.status).toBe(404);
  });
});