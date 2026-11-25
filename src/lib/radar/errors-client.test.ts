import { describe, expect, it } from "vitest";

import { resolveRadarErrorMessage } from "./errors-client";

describe("resolveRadarErrorMessage", () => {
  it("legt rate_limited uit in gewone woorden", () => {
    expect(resolveRadarErrorMessage("rate_limited")).toBe(
      "Radar tijdelijk niet beschikbaar, probeer het zo opnieuw.",
    );
  });

  it("noemt alleen KNMI_WMS_API_KEY bij missing_key", () => {
    const message = resolveRadarErrorMessage("missing_key");
    expect(message).toContain("KNMI_WMS_API_KEY");
    expect(message).not.toContain("KNMI_API_KEY");
  });
});
