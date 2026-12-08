type UpstreamInit = {
  headers?: HeadersInit;
  signal?: AbortSignal;
};

/**
 * Server-side fetch that cannot opt into the Next.js Data Cache.
 * Caching belongs on the route's CDN Cache-Control header, or in one
 * `unstable_cache` for small JSON that is also read on the server.
 */
export function upstreamFetch(url: string | URL, init?: UpstreamInit): Promise<Response> {
  const requestInit: RequestInit = { cache: "no-store" };
  if (init?.headers !== undefined) {
    requestInit.headers = init.headers;
  }
  if (init?.signal !== undefined) {
    requestInit.signal = init.signal;
  }
  return fetch(url, requestInit);
}
