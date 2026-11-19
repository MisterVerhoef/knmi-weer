import type { StationErrorCode } from "./types";

export class StationUpstreamError extends Error {
  readonly code: StationErrorCode;
  readonly httpStatus: number;

  constructor(code: StationErrorCode, httpStatus: number, message?: string) {
    super(message ?? code);
    this.name = "StationUpstreamError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}