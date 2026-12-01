// Refreshes src/data/flavorCharacter.json from neru's analysis output
// (data/private/analysis/roast_origin.csv, written by scripts/flavor_analysis.py, #120).
//
// Only the values are replaced: the rows (paths) stay as they are, because the
// site leaves out single-child nodes such as Sweet > Honey and looks up their
// only child instead (FlavorDetail). Each row is matched by level and its last
// name; the script stops if a row has no match.
//
// Usage: python3 scripts/flavor_analysis.py && node scripts/update_flavor_character.mjs
import { readFile, writeFile } from "node:fs/promises";
import { csvParse } from "d3-dsv";

const source = new URL(
  "../data/private/analysis/roast_origin.csv",
  import.meta.url,
);
const target = new URL("../src/data/flavorCharacter.json", import.meta.url);

const KIND = {
  焙煎: "roast",
  産地: "origin",
  "両方・はっきりしない": "both",
  どちらでもあまり決まらない: "weak",
};

// "L2:Fruity>Other Fruit" -> "2:Other Fruit"
const keyOf = (tag) => {
  const [level, name] = tag.split(/:(.*)/s);
  return `${level.slice(1)}:${name.split(">").at(-1)}`;
};

const csv = await readFile(source, "utf8");
const analysis = new Map(
  csvParse(csv.replace(/^﻿/, "")).map((r) => [keyOf(r.tag), r]),
);
const rows = JSON.parse(await readFile(target, "utf8"));

const changed = [];
const updated = rows.map((row) => {
  const r = analysis.get(`${row.level}:${row.path.at(-1)}`);
  if (!r) throw new Error(`no analysis row for ${row.path.join(" > ")}`);
  const kind = KIND[r.kind];
  if (!kind) throw new Error(`unknown kind "${r.kind}" for ${r.tag}`);
  if (kind !== row.kind)
    changed.push(`${row.path.join(" > ")}: ${row.kind} -> ${kind}`);
  return {
    path: row.path,
    level: row.level,
    kind,
    n: Number(r.n),
    roast: Number(r.roast_pct),
    origin: Number(r.origin_pct),
    shareLo: Math.round(Number(r.roast_share_lo) * 100),
    shareHi: Math.round(Number(r.roast_share_hi) * 100),
  };
});

// One row per line, as before, so diffs stay readable.
await writeFile(
  target,
  `[\n${updated.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`,
);
console.log(`updated ${updated.length} rows`);
console.log(changed.length ? changed.join("\n") : "no kind changed");
