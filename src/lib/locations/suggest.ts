import type { LocationSuggestion } from "./types";

export type ParsedPlaceLabel = {
  name: string;
  subtitle: string;
};

const TYPE_LABELS: Record<string, string> = {
  woonplaats: "Woonplaats",
  gemeente: "Gemeente",
  adres: "Adres",
};

function typeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}

function formatTypeProvinceSubtitle(type: string, provincie: string): string {
  const label = typeLabel(type);
  const region = provincie.trim();
  if (!region) {
    return label;
  }
  return `${label} · ${region}`;
}

/** Parses PDOK weergavenaam into clean name and type · provincie subtitle. */
export function formatPlaceLabel(
  weergavenaam: string,
  type: string,
): ParsedPlaceLabel {
  const trimmed = weergavenaam.trim();

  if (type === "gemeente") {
    const name = trimmed.replace(/^Gemeente\s+/i, "").trim() || trimmed;
    return {
      name,
      subtitle: formatTypeProvinceSubtitle("gemeente", name),
    };
  }

  const parts = trimmed.split(",").map((p) => p.trim()).filter(Boolean);
  const name = parts[0] ?? trimmed;

  if (parts.length < 2) {
    return {
      name,
      subtitle: typeLabel(type === "adres" ? "adres" : type),
    };
  }

  const provincie = parts[2] ?? parts[parts.length - 1] ?? "";
  return {
    name,
    subtitle: formatTypeProvinceSubtitle(type, provincie),
  };
}

export function formatGemeenteProvincie(
  plaats: string,
  gemeente: string,
  provincie: string,
): string {
  const chunks: string[] = [];
  if (gemeente && gemeente !== plaats) {
    chunks.push(gemeente);
  } else if (gemeente) {
    chunks.push(gemeente);
  }
  if (provincie && provincie !== gemeente && provincie !== plaats) {
    chunks.push(provincie);
  } else if (provincie && chunks.length === 0) {
    chunks.push(provincie);
  }
  if (chunks.length === 0 && gemeente) {
    return gemeente;
  }
  return chunks.join(", ");
}

export function rankSuggestions(
  items: LocationSuggestion[],
  query: string,
): LocationSuggestion[] {
  const q = query.trim().toLowerCase();

  return [...items].sort((a, b) => {
    const scoreA = suggestionRankScore(a, q);
    const scoreB = suggestionRankScore(b, q);
    if (scoreA !== scoreB) {
      return scoreA - scoreB;
    }
    return a.name.localeCompare(b.name, "nl");
  });
}

function suggestionRankScore(item: LocationSuggestion, q: string): number {
  const nameLower = item.name.toLowerCase();
  const startsWithQuery = q.length > 0 && nameLower.startsWith(q);

  if (startsWithQuery && item.type === "woonplaats") {
    return 0;
  }
  if (startsWithQuery && item.type === "gemeente") {
    return 1;
  }
  if (startsWithQuery) {
    return 2;
  }

  const typeTier =
    item.type === "woonplaats" ? 10 : item.type === "gemeente" ? 11 : 12;
  return typeTier;
}

export function buildSuggestionFromWeergavenaam(
  id: string,
  weergavenaam: string,
  type: string,
): LocationSuggestion {
  const { name, subtitle } = formatPlaceLabel(weergavenaam, type);
  return {
    id,
    name,
    subtitle,
    type,
    label: weergavenaam,
  };
}