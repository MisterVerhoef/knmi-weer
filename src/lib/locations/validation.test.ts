import { describe, expect, it } from "vitest";

import { parseLocationQueryParams } from "./validation";

describe("parseLocationQueryParams", () => {
  it("requires q or id", () => {
    expect(parseLocationQueryParams(null, null).mode).toBe("error");
  });

  it("rejects both q and id", () => {
    const result = parseLocationQueryParams("ams", "wpl-1");
    expect(result).toMatchObject({ mode: "error", code: "invalid_params" });
  });

  it("accepts suggest query", () => {
    const result = parseLocationQueryParams("amsterdam", null);
    expect(result).toEqual({ mode: "suggest", q: "amsterdam" });
  });

  it("accepts lookup id", () => {
    const result = parseLocationQueryParams(null, "wpl-abc");
    expect(result).toEqual({ mode: "lookup", id: "wpl-abc" });
  });
});