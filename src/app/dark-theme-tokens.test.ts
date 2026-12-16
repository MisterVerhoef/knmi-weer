import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The dark theme is declared twice in globals.css: once for "follow the system"
// (@media (prefers-color-scheme: dark) :root:not([data-theme="light"])) and once
// for the explicit choice (:root[data-theme="dark"]). Both copies must define the
// same custom properties with the same values, otherwise the two dark modes drift.

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

type Rule = { selector: string; body: string; media: string | null };

/** Collect leaf rules (selector + declarations) with the at-rule they sit in. */
function leafRules(source: string, media: string | null = null): Rule[] {
  const rules: Rule[] = [];
  let index = 0;
  while (index < source.length) {
    const open = source.indexOf("{", index);
    if (open === -1) break;
    const prelude = source.slice(index, open).trim();
    let depth = 1;
    let end = open + 1;
    while (end < source.length && depth > 0) {
      if (source[end] === "{") depth += 1;
      if (source[end] === "}") depth -= 1;
      end += 1;
    }
    const body = source.slice(open + 1, end - 1);
    if (prelude.startsWith("@")) {
      if (body.includes("{")) rules.push(...leafRules(body, prelude));
    } else {
      rules.push({ selector: prelude.replace(/\s+/g, " "), body, media });
    }
    index = end;
  }
  return rules;
}

function customProperties(rules: Rule[]): Map<string, string> {
  const props = new Map<string, string>();
  for (const rule of rules) {
    for (const declaration of rule.body.split(";")) {
      const match = /^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(declaration);
      if (match) props.set(match[1], match[2].replace(/\s+/g, " "));
    }
  }
  return props;
}

const rules = leafRules(css);
const systemDark = rules.filter(
  (rule) =>
    rule.media !== null &&
    /prefers-color-scheme:\s*dark/.test(rule.media) &&
    rule.selector === ':root:not([data-theme="light"])',
);
const explicitDark = rules.filter(
  (rule) => rule.media === null && rule.selector === ':root[data-theme="dark"]',
);

describe("dark theme tokens in globals.css", () => {
  it("declares dark tokens for both the system preference and the explicit dark choice", () => {
    expect(systemDark.length).toBeGreaterThan(0);
    expect(explicitDark.length).toBeGreaterThan(0);
  });

  it("keeps the system-dark and explicit-dark token blocks identical", () => {
    const system = customProperties(systemDark);
    const explicit = customProperties(explicitDark);
    const names = [...new Set([...system.keys(), ...explicit.keys()])].sort();
    const differences = names
      .filter((name) => system.get(name) !== explicit.get(name))
      .map(
        (name) =>
          `${name}: system-dark=${system.get(name) ?? "(missing)"}, explicit-dark=${explicit.get(name) ?? "(missing)"}`,
      );
    expect(differences).toEqual([]);
  });
});
