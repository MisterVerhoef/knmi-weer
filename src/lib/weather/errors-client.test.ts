import { describe, expect, it } from "vitest";

import {
  OFFLINE_ERROR_MESSAGE,
  resolveWeatherErrorMessage,
  weatherErrorAllowsRetry,
  WEATHER_ERROR_MESSAGES,
} from "./errors-client";

describe("resolveWeatherErrorMessage", () => {
  it("maps known API codes to Dutch copy", () => {
    expect(resolveWeatherErrorMessage("out_of_domain")).toBe(
      WEATHER_ERROR_MESSAGES.out_of_domain,
    );
    expect(resolveWeatherErrorMessage("upstream_error")).toBe(
      WEATHER_ERROR_MESSAGES.upstream_error,
    );
    expect(resolveWeatherErrorMessage("rate_limited")).toBe(
      WEATHER_ERROR_MESSAGES.rate_limited,
    );
  });

  it("maps offline", () => {
    expect(resolveWeatherErrorMessage("offline")).toBe(OFFLINE_ERROR_MESSAGE);
  });
});

describe("weatherErrorAllowsRetry", () => {
  it("allows retry for upstream and offline only", () => {
    expect(weatherErrorAllowsRetry("upstream_error")).toBe(true);
    expect(weatherErrorAllowsRetry("offline")).toBe(true);
    expect(weatherErrorAllowsRetry("rate_limited")).toBe(false);
    expect(weatherErrorAllowsRetry("out_of_domain")).toBe(false);
  });
});