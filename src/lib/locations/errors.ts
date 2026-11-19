import type { LocationErrorCode } from "./types";

export class LocationUpstreamError extends Error {
  readonly code: LocationErrorCode;
  readonly httpStatus: number;

  constructor(code: LocationErrorCode, httpStatus: number, message?: string) {
    super(message ?? code);
    this.name = "LocationUpstreamError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}