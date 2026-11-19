export type LocationErrorCode =
  | "invalid_params"
  | "upstream_error"
  | "not_found";

export type LocationErrorBody = {
  error: {
    code: LocationErrorCode;
    message: string;
  };
};

export type LocationSuggestion = {
  id: string;
  /** Raw PDOK weergavenaam (for lookup display in input). */
  label: string;
  /** Primary line: plaats- or gemeentenaam. */
  name: string;
  /** Secondary line: gemeente, provincie (deduped). */
  subtitle: string;
  type: string;
};

export type LocationSuggestResponse = {
  results: LocationSuggestion[];
};

export type ResolvedLocation = {
  id: string;
  /** Clean name for card title and URL. */
  name: string;
  label: string;
  latitude: number;
  longitude: number;
};

export type LocationLookupResponse = {
  location: ResolvedLocation;
};

/** Raw PDOK Locatieserver payloads (subset). */
export type PdokSuggestDoc = {
  id?: string;
  weergavenaam?: string;
  type?: string;
};

export type PdokLookupDoc = {
  id?: string;
  weergavenaam?: string;
  centroide_ll?: string;
  type?: string;
};