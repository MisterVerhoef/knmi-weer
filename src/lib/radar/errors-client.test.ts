import { describe, expect, it } from "vitest";

import { resolveRadarErrorMessage } from "./errors-client";

describe("resolveRadarErrorMessage", () => {
  it("legt rate_limited uit als tijdelijk druk met laatste beeld", () => {
    expect(resolveRadarErrorMessage("rate_limited")).toBe(
      "KNMI-radar tijdelijk druk, laatste beeld wordt getoond",
    );
  });

  it("noemt alleen KNMI_WMS_API_KEY bij missing_key", () => {
    const message = resolveRadarErrorMessage("missing_key");
    expect(message).toContain("KNMI_WMS_API_KEY");
    expect(message).not.toContain("KNMI_API_KEY");
  });
});
