import {
  PHENOMENON_LABEL_NL,
  WARNINGS_TEST_DATA_CUTOFF,
} from "./constants";
import { isWarningGeometry } from "./geometry";
import type {
  WarningColor,
  WarningPartView,
  WarningSeverity,
  WarningType,
  WarningView,
} from "./types";

const COLOR_RANK: Record<WarningColor, number> = {
  red: 3,
  orange: 2,
  yellow: 1,
};

const CUTOFF_MS = Date.parse(WARNINGS_TEST_DATA_CUTOFF);

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function localizedText(container: unknown, key: string): string | null {
  if (!isObject(container)) {
    return null;
  }
  const nl = isObject(container.nl) ? container.nl : null;
  const en = isObject(container.en) ? container.en : null;
  return (nl && asString(nl[key])) || (en && asString(en[key])) || null;
}

function areaDescription(part: JsonObject): string {
  const raw = part.area_description ?? part["area description"] ?? part.areaDescription;
  if (isObject(raw)) {
    return asString(raw.nl) ?? asString(raw.en) ?? "";
  }
  return asString(raw) ?? "";
}

function isActual(value: unknown): boolean {
  return asString(value) === "Actual";
}

function isActive(value: unknown): boolean {
  return asString(value) === "active";
}

function isAfterCutoff(...candidates: unknown[]): boolean {
  for (const value of candidates) {
    const text = asString(value);
    if (!text) {
      continue;
    }
    const time = Date.parse(text);
    if (Number.isFinite(time) && time < CUTOFF_MS) {
      return false;
    }
  }
  return true;
}

function parseColor(value: unknown, severity: unknown): WarningColor | null {
  const color = asString(value)?.toLowerCase();
  if (color === "yellow" || color === "orange" || color === "red") {
    return color;
  }
  const sev = asString(severity);
  if (sev === "Moderate") {
    return "yellow";
  }
  if (sev === "Severe") {
    return "orange";
  }
  if (sev === "Extreme") {
    return "red";
  }
  return null;
}

function parseSeverity(value: unknown, color: WarningColor): WarningSeverity {
  const sev = asString(value);
  if (sev === "Moderate" || sev === "Severe" || sev === "Extreme") {
    return sev;
  }
  if (color === "orange") {
    return "Severe";
  }
  if (color === "red") {
    return "Extreme";
  }
  return "Moderate";
}

function parseType(value: unknown): WarningType {
  return asString(value) === "potentially-dangerous-weather"
    ? "potentially-dangerous-weather"
    : "warning";
}

function phenomenonNl(raw: string): string {
  return PHENOMENON_LABEL_NL[raw] ?? raw;
}

function parsePart(raw: unknown): WarningPartView | null {
  if (!isObject(raw)) {
    return null;
  }
  if (!isActive(raw.status)) {
    return null;
  }
  const color = parseColor(raw.color, raw.severity);
  if (!color) {
    return null;
  }
  const id = asString(raw.part_uuid) ?? asString(raw.id);
  const onset = asString(raw.onset);
  const expires = asString(raw.expires);
  if (!id || !onset || !expires) {
    return null;
  }
  if (!isAfterCutoff(raw.version_dt, onset)) {
    return null;
  }
  const geometry = isWarningGeometry(raw.area)
    ? raw.area
    : isWarningGeometry(raw.geometry)
      ? raw.geometry
      : null;
  return {
    id,
    color,
    severity: parseSeverity(raw.severity, color),
    areaDescription: areaDescription(raw),
    onset,
    expires,
    probabilityRange: asString(raw.probability_percentage_range),
    geometry,
  };
}

function highestColor(parts: WarningPartView[]): WarningColor {
  return parts.reduce<WarningColor>((best, part) => {
    return COLOR_RANK[part.color] > COLOR_RANK[best] ? part.color : best;
  }, "yellow");
}

function parseSet(raw: unknown): WarningView | null {
  if (!isObject(raw)) {
    return null;
  }
  if (!isActual(raw.operational_status) || !isActive(raw.status)) {
    return null;
  }
  if (!isAfterCutoff(raw.version_dt, raw.onset)) {
    return null;
  }
  const parts = (Array.isArray(raw.parts) ? raw.parts : [])
    .map(parsePart)
    .filter((part): part is WarningPartView => part !== null);
  if (parts.length === 0) {
    return null;
  }
  const id = asString(raw.warning_set_uuid) ?? asString(raw.id);
  const onset = asString(raw.onset) ?? parts[0]!.onset;
  const expires = asString(raw.expires) ?? parts[parts.length - 1]!.expires;
  if (!id) {
    return null;
  }
  const texts = raw.texts;
  const guidance = raw.guidance;
  const phenomenon = asString(raw.phenomenon) ?? "Waarschuwing";
  const headline =
    localizedText(texts, "headline") ??
    `${phenomenonNl(phenomenon)} · ${parts[0] ? labelColor(parts) : ""}`.trim();
  return {
    id,
    type: parseType(raw.warning_type),
    phenomenon,
    phenomenonNl: phenomenonNl(phenomenon),
    onset,
    expires,
    issuedAt: asString(raw.version_dt),
    headline,
    description: localizedText(texts, "description") ?? "",
    detailedDescription: localizedText(texts, "detailed_description"),
    impact: localizedText(guidance, "impact"),
    instruction: localizedText(guidance, "instruction"),
    parts,
  };
}

function labelColor(parts: WarningPartView[]): string {
  const color = highestColor(parts);
  if (color === "red") {
    return "Code rood";
  }
  if (color === "orange") {
    return "Code oranje";
  }
  return "Code geel";
}

export function snapshotGeneratedAt(snapshot: unknown): string | null {
  if (!isObject(snapshot) || !isObject(snapshot.metadata)) {
    return null;
  }
  return asString(snapshot.metadata.generated_at);
}

export function parseWarningSnapshot(snapshot: unknown): WarningView[] {
  if (!isObject(snapshot) || !Array.isArray(snapshot.warnings)) {
    return [];
  }
  const warnings = snapshot.warnings
    .map(parseSet)
    .filter((item): item is WarningView => item !== null);
  warnings.sort((a, b) => {
    const colorDelta = COLOR_RANK[highestColor(b.parts)] - COLOR_RANK[highestColor(a.parts)];
    if (colorDelta !== 0) {
      return colorDelta;
    }
    if (a.type !== b.type) {
      return a.type === "warning" ? -1 : 1;
    }
    return a.onset.localeCompare(b.onset);
  });
  return warnings;
}
