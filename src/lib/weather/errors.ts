import type { WeatherErrorCode } from "./types";

export class WeatherUpstreamError extends Error {
  readonly code: WeatherErrorCode;
  readonly httpStatus: number;

  constructor(code: WeatherErrorCode, httpStatus: number, message?: string) {
    super(message ?? code);
    this.name = "WeatherUpstreamError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}