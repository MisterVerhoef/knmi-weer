/**
 * Stops the Data Cache mistakes from #16 and #32:
 * - image bytes in unstable_cache (ArrayBuffer becomes {}, then base64 rewrites)
 * - fetch(..., { next: { revalidate } }) and a second unstable_cache on CDN-only modules
 * - raw fetch() in server loaders, which can opt into that cache
 */

const FRAME_CACHE_PREFIXES = [
  "src/app/api/radar/frame/",
  "src/app/api/radar/forecast/frame/",
  "src/app/api/terrain/",
];

const FRAME_CACHE_FILES = ["src/lib/radar/frame-data-cache.ts"];

const CDN_ONLY_PREFIXES = [
  "src/lib/weather/",
  "src/lib/ensemble/",
  "src/lib/locations/",
];

const SERVER_FETCH_PREFIXES = [
  "src/app/api/",
  "src/lib/air/",
  "src/lib/atmosphere/",
  "src/lib/clouds/",
  "src/lib/ensemble/",
  "src/lib/locations/",
  "src/lib/model-grid/",
  "src/lib/station/",
  "src/lib/warnings/",
  "src/lib/weather/",
];

const SERVER_FETCH_FILES = ["src/lib/radar/wms.ts"];

const UPSTREAM_FETCH_FILE = "src/lib/http/upstream-fetch.ts";

function projectPath(filename) {
  const norm = String(filename).replaceAll("\\", "/");
  const at = norm.lastIndexOf("/src/");
  if (at >= 0) {
    return norm.slice(at + 1);
  }
  return norm.startsWith("src/") ? norm : norm;
}

function matchesPrefix(rel, prefixes) {
  return prefixes.some((prefix) => rel.startsWith(prefix));
}

function isFrameCachePath(rel) {
  return matchesPrefix(rel, FRAME_CACHE_PREFIXES) || FRAME_CACHE_FILES.includes(rel);
}

function isCdnOnlyPath(rel) {
  return matchesPrefix(rel, CDN_ONLY_PREFIXES);
}

function isServerFetchPath(rel) {
  return matchesPrefix(rel, SERVER_FETCH_PREFIXES) || SERVER_FETCH_FILES.includes(rel);
}

function propName(key) {
  if (!key) {
    return null;
  }
  if (key.type === "Identifier") {
    return key.name;
  }
  if (key.type === "Literal" && typeof key.value === "string") {
    return key.value;
  }
  return null;
}

function objectHasRevalidate(node) {
  if (!node || node.type !== "ObjectExpression") {
    return false;
  }
  return node.properties.some(
    (property) =>
      (property.type === "Property" || property.type === "ObjectProperty") &&
      propName(property.key) === "revalidate",
  );
}

function importsUnstableCache(node) {
  if (node.source?.value !== "next/cache") {
    return false;
  }
  return node.specifiers.some(
    (specifier) =>
      specifier.type === "ImportSpecifier" &&
      (specifier.imported?.name === "unstable_cache" ||
        specifier.imported?.value === "unstable_cache"),
  );
}

const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep image bytes and CDN-cached responses out of the Next.js Data Cache.",
    },
    schema: [],
    messages: {
      directFetch:
        'Call upstreamFetch() from @/lib/http/upstream-fetch instead of fetch(). upstreamFetch always sets cache: "no-store", so this request cannot opt into the Next.js Data Cache with next.revalidate (the write that filled the Vercel quota: DEM tiles and a second cache layer on top of unstable_cache, #32).',
      nextRevalidate:
        'Remove next.revalidate. It writes the Vercel Data Cache. Use upstreamFetch() (cache: "no-store") and, only for small JSON that is also read on the server, a single unstable_cache. Stacking both is the double write #32 removed; immutable images must not use either.',
      frameUnstableCache:
        'Do not call unstable_cache from a radar frame route, the DEM tile route, or frame-data-cache. Next\'s Data Cache JSON-serialises ArrayBuffers to {} (broken PNGs after the first hit, #16) and rewrites immutable images until the write quota is gone (#32). Use upstreamFetch and a Cache-Control: immutable response; radar frames keep the in-process memory cache.',
      cdnUnstableCache:
        "Do not use unstable_cache in weather, ensemble, or location modules. They are only reached through a route that already sets CDN Cache-Control, and a Data Cache entry per coordinate or query is what #32 removed. Use upstreamFetch and leave caching to that route header.",
      base64DataCache:
        "Do not base64-encode image bytes into unstable_cache. That survived JSON serialisation (#16) and still rewrote immutable frames into the Data Cache (#32). Delete the data-cache wrapper; serve the bytes with upstreamFetch and Cache-Control: immutable.",
    },
  },
  create(context) {
    const rel = projectPath(context.filename ?? context.getFilename());
    if (!rel.startsWith("src/") || rel.includes(".test.") || rel.includes("/test-utils/")) {
      return {};
    }

    const frameBan = isFrameCachePath(rel);
    const cdnBan = isCdnOnlyPath(rel);
    const sourceText = context.sourceCode.getText();
    const base64Ban =
      sourceText.includes('.toString("base64")') || sourceText.includes(".toString('base64')");

    return {
      ImportDeclaration(node) {
        if (!importsUnstableCache(node)) {
          return;
        }
        if (frameBan) {
          context.report({ node, messageId: "frameUnstableCache" });
          return;
        }
        if (cdnBan) {
          context.report({ node, messageId: "cdnUnstableCache" });
        }
      },
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type !== "Identifier") {
          return;
        }
        if (callee.name === "unstable_cache") {
          if (frameBan) {
            context.report({ node, messageId: "frameUnstableCache" });
            return;
          }
          if (cdnBan) {
            context.report({ node, messageId: "cdnUnstableCache" });
            return;
          }
          if (base64Ban) {
            context.report({ node, messageId: "base64DataCache" });
          }
          return;
        }
        if (
          callee.name === "fetch" &&
          isServerFetchPath(rel) &&
          rel !== UPSTREAM_FETCH_FILE
        ) {
          context.report({ node, messageId: "directFetch" });
        }
      },
      Property(node) {
        if (propName(node.key) !== "next" || !objectHasRevalidate(node.value)) {
          return;
        }
        context.report({ node, messageId: "nextRevalidate" });
      },
    };
  },
};

module.exports = rule;
