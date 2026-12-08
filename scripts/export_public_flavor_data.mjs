// Writes the public subset of the paid RoasterDB snapshot used by the flavor explorer.
//
// License (data/private/roasterdb/<version>/COMMERCIAL_LICENSE.md): app features built on
// the data may be published, but the raw dataset (or a substantial, trivially transformed
// portion) may not, and source_url must be kept. So this keeps only the fields the app
// displays, for products that carry flavor tags. Seller descriptions (tasting_notes_raw)
// are deliberately left out; `npm run dev` adds them locally from the private JSON.
//
// Mis-extracted tags (honey process, the coffee cherry, orange blossom, …) are
// dropped with the same rules as scripts/flavor_analysis.py (src/lib/flavorCorrections.js).
//
// Usage: npm run export:flavor-data
//        ROASTERDB_VERSION=2026.10 npm run export:flavor-data   (another snapshot)
import { readFile, writeFile } from "node:fs/promises";
import { csvParse } from "d3-dsv";
import { keepTag } from "../src/lib/flavorCorrections.js";
import { aggregateFlavorRows } from "../src/lib/flavorData.js";

const VERSION = process.env.ROASTERDB_VERSION || "2026.12";
const source = new URL(
  `../data/private/roasterdb/${VERSION}/roasterdb_export.csv`,
  import.meta.url,
);
const output = new URL("../src/data/flavor_beans.json", import.meta.url);

const FIELDS = [
  "title",
  "source_roaster",
  "origin_country",
  "origin_region",
  "process_method",
  "roast_level",
  "varietals",
  "weight_grams",
  "altitude_min_meters",
  "altitude_max_meters",
  "price_currency",
  "price_value",
  "source_url",
];

const csv = await readFile(source, "utf8");
const rows = csvParse(csv.replace(/^﻿/, ""));

// The correction rules read the description. Some snapshots (2026.10) leave
// it out of the CSV, so take it from the JSON export of the same snapshot;
// without it every Honey tag would be dropped and no other tag would be.
if (!rows.columns.includes("tasting_notes_raw")) {
  const products = JSON.parse(
    await readFile(new URL("roasterdb_export.json", source), "utf8"),
  );
  const key = (r) => JSON.stringify([r.source_roaster, r.product_id]);
  const notes = new Map(products.map((r) => [key(r), r.tasting_notes_raw]));
  const missing = rows.filter((r) => !notes.has(key(r))).length;
  if (missing) throw new Error(`${missing} CSV rows have no JSON description`);
  for (const r of rows) r.tasting_notes_raw = notes.get(key(r)) ?? "";
}

const { beans, totalRows, totalProducts, dropped } = aggregateFlavorRows(
  rows,
  keepTag,
);
console.log("dropped mis-extracted tags (CSV rows):", dropped);

const publicBeans = beans
  .filter((bean) => bean.paths.length)
  .map((bean) => {
    const record = { id: bean.id };
    for (const field of FIELDS) {
      const value = bean[field]?.trim();
      if (value) record[field] = value;
    }
    record.paths = bean.paths;
    record.confidence = bean.confidence;
    return record;
  });

const missingSource = publicBeans.filter((b) => !b.source_url).length;
if (missingSource) throw new Error(`${missingSource} beans lack source_url`);

// One bean per line keeps git diffs readable when the snapshot is updated.
const json = `{"datasetVersion":${JSON.stringify(VERSION)},"totalRows":${totalRows},"totalProducts":${totalProducts},"beans":[\n${publicBeans
  .map((bean) => JSON.stringify(bean))
  .join(",\n")}\n]}\n`;
await writeFile(output, json);
console.log(
  `wrote ${publicBeans.length} beans (${(json.length / 1024).toFixed(0)} KB) to src/data/flavor_beans.json`,
);
