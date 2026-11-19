import type { LocationSuggestion } from "./types";

export type ParsedPlaceLabel = {
  name: string;
  subtitle: string;
};

/** Parses PDOK weergavenaam into display name and gemeente/provincie subtitle. */
export function formatPlaceLabel(
  weergavenaam: string,
  type: string,
): ParsedPlaceLabel {
  const trimmed = weergavenaam.trim();

  if (type === "gemeente") {
    const name = trimmed.replace(/^Gemeente\s+/i, "").trim() || trimmed;
    return { name, subtitle: "Gemeente" };
  }

  const parts = trimmed.split(",").map((p) => p.trim()).filter(Boolean);
  const name = parts[0] ?? trimmed;

  if (parts.length < 2) {
    return { name, subtitle: type === "adres" ? "Adres" : "" };
  }

  const gemeente = parts[1] ?? name;
  const provincie = parts[2] ?? parts[parts.length - 1] ?? "";

  const subtitle = formatGemeenteProvincie(name, gemeente, provincie);
  return { name, subtitle };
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