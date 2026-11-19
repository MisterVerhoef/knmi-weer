import type { LocationErrorCode } from "./types";

const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 100;

export type ParsedLocationQuery =
  | { mode: "suggest"; q: string }
  | { mode: "lookup"; id: string }
  | { mode: "error"; code: LocationErrorCode; message: string };

export function parseLocationQueryParams(
  qRaw: string | null,
  idRaw: string | null,
): ParsedLocationQuery {
  const hasQ = qRaw !== null && qRaw.trim() !== "";
  const hasId = idRaw !== null && idRaw.trim() !== "";

  if (hasQ && hasId) {
    return {
      mode: "error",
      code: "invalid_params",
      message: "Provide either q or id, not both.",
    };
  }

  if (!hasQ && !hasId) {
    return {
      mode: "error",
      code: "invalid_params",
      message: "Parameter q or id is required.",
    };
  }

  if (hasId) {
    const id = idRaw!.trim();
    if (id.length > 200) {
      return {
        mode: "error",
        code: "invalid_params",
        message: "Parameter id is too long.",
      };
    }
    return { mode: "lookup", id };
  }

  const q = qRaw!.trim();
  if (q.length < MIN_QUERY_LENGTH) {
    return {
      mode: "error",
      code: "invalid_params",
      message: `Parameter q must be at least ${MIN_QUERY_LENGTH} characters.`,
    };
  }
  if (q.length > MAX_QUERY_LENGTH) {
    return {
      mode: "error",
      code: "invalid_params",
      message: `Parameter q must be at most ${MAX_QUERY_LENGTH} characters.`,
    };
  }

  return { mode: "suggest", q };
}