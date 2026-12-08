import { createRequire } from "node:module";

import { Linter } from "eslint";
import { describe, expect, it } from "vitest";
import type { Rule } from "eslint";

const require = createRequire(import.meta.url);
const rule = require("../../../eslint-rules/no-data-cache-bytes.cjs") as Rule.RuleModule;

const linter = new Linter();

function lint(code: string, filename: string) {
  return linter.verify(
    code,
    [
      {
        files: ["**/*.{ts,tsx,js,mjs,cjs}"],
        languageOptions: { ecmaVersion: 2022, sourceType: "module" },
        plugins: { knmi: { rules: { "no-data-cache-bytes": rule } } },
        rules: { "knmi/no-data-cache-bytes": "error" },
      },
    ],
    { filename },
  );
}

function ids(code: string, filename: string) {
  return lint(code, filename).map((message) => message.messageId);
}

describe("knmi/no-data-cache-bytes", () => {
  it("rejects the pre-#16 frame route that cached an ArrayBuffer in unstable_cache", () => {
    const code = `
      import { unstable_cache } from "next/cache";

      async function fetchFrameWithCache(cacheKey, params) {
        return unstable_cache(
          () => fetchRadarFramePng(params),
          ["radar-frame", cacheKey],
          { revalidate: 300 },
        )();
      }
    `;
    const found = ids(code, "src/app/api/radar/frame/route.ts");
    expect(found).toContain("frameUnstableCache");
  });

  it("rejects the pre-#32 forecast frame route the same way", () => {
    const code = `
      import { unstable_cache } from "next/cache";
      export function load() {
        return unstable_cache(() => fetchForecastFramePng(), ["radar-forecast-frame"], {
          revalidate: 300,
        })();
      }
    `;
    expect(ids(code, "src/app/api/radar/forecast/frame/route.ts")).toContain(
      "frameUnstableCache",
    );
  });

  it("rejects the #16 base64 workaround that #32 still had to remove", () => {
    const code = `
      import { unstable_cache } from "next/cache";

      export async function fetchFrameThroughDataCache(keyParts, fetchFrame, revalidateSeconds) {
        return unstable_cache(
          async () => {
            const frame = await fetchFrame();
            return { base64: Buffer.from(frame.body).toString("base64"), contentType: frame.contentType };
          },
          keyParts,
          { revalidate: revalidateSeconds },
        )();
      }
    `;
    const found = ids(code, "src/lib/radar/frame-data-cache.ts");
    expect(found).toContain("frameUnstableCache");
  });

  it("rejects the pre-#32 DEM fetch that wrote one Data Cache entry per tile", () => {
    const code = `
      export async function GET() {
        const upstream = await fetch(demTileUpstreamUrl(z, x, y), {
          next: { revalidate: 86400 },
        });
        return upstream.arrayBuffer();
      }
    `;
    const found = ids(code, "src/app/api/terrain/dem/[z]/[x]/[y]/route.ts");
    expect(found).toContain("directFetch");
    expect(found).toContain("nextRevalidate");
  });

  it("rejects the pre-#32 weather module that cached twice", () => {
    const code = `
      import { unstable_cache } from "next/cache";

      async function fetchOpenMeteoForecast(url) {
        return fetch(url, { next: { revalidate: 3600 } });
      }

      export function getWeatherForecast() {
        return unstable_cache(fetchOpenMeteoForecast, ["knmi-forecast"], { revalidate: 3600 })();
      }
    `;
    const found = ids(code, "src/lib/weather/open-meteo.ts");
    expect(found).toContain("directFetch");
    expect(found).toContain("nextRevalidate");
    expect(found).toContain("cdnUnstableCache");
  });

  it("rejects the pre-#32 PDOK module that cached twice", () => {
    const code = `
      import { unstable_cache } from "next/cache";

      async function fetchPdok(url) {
        return fetch(url, { next: { revalidate: 300 } });
      }

      export function getLocationSuggestions(q) {
        return unstable_cache(() => fetchPdok(q), ["pdok-suggest", q], { revalidate: 300 })();
      }
    `;
    const found = ids(code, "src/lib/locations/pdok.ts");
    expect(found).toContain("cdnUnstableCache");
    expect(found).toContain("nextRevalidate");
  });

  it("rejects a legend-style image fetch with no cache option", () => {
    const code = `
      async function fetchRadarLegendForAuth(url, headers) {
        const response = await fetch(url, { headers });
        return response.arrayBuffer();
      }
    `;
    expect(ids(code, "src/lib/radar/wms.ts")).toContain("directFetch");
  });

  it("allows one unstable_cache of small JSON and upstreamFetch", () => {
    const code = `
      import { unstable_cache } from "next/cache";
      import { upstreamFetch } from "@/lib/http/upstream-fetch";

      async function fetchTimes(url) {
        const response = await upstreamFetch(url);
        return response.json();
      }

      const getCachedRadarTimes = unstable_cache(fetchTimes, ["radar-wms-times"], {
        revalidate: 180,
      });
    `;
    expect(ids(code, "src/lib/radar/wms.ts")).toEqual([]);
  });

  it("allows upstreamFetch in the CDN-only weather module", () => {
    const code = `
      import { upstreamFetch } from "@/lib/http/upstream-fetch";
      export function load(url) {
        return upstreamFetch(url, { signal: AbortSignal.timeout(1000) });
      }
    `;
    expect(ids(code, "src/lib/weather/open-meteo.ts")).toEqual([]);
  });
});
