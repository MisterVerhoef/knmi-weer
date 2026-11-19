export type RadarErrorCode =
  | "invalid_params"
  | "radar_unavailable"
  | "rate_limited"
  | "missing_key"
  | "upstream_error";

export class RadarUpstreamError extends Error {
  readonly code: RadarErrorCode;
  readonly httpStatus: number;

  constructor(code: RadarErrorCode, httpStatus: number, message?: string) {
    super(message ?? code);
    this.name = "RadarUpstreamError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}