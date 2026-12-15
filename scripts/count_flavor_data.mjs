// Prints how many rows, products and beans remain at each step, for the
// "data" section of docs/research.md. Reads src/data/flavor_beans.json, so run
// `npm run export:flavor-data` for the snapshot you want first.
//
// Usage: node scripts/count_flavor_data.mjs
import { readFile } from "node:fs/promises";
import { buildFlavorIndex } from "../src/lib/flavorData.js";
import { beanAttributes } from "../src/lib/flavorStats.js";

const published = JSON.parse(
  await readFile(new URL("../src/data/flavor_beans.json", import.meta.url)),
);
const data = buildFlavorIndex(published);
const { origins, attrs } = beanAttributes(data.beans);
const count = (keep) => data.beans.filter((b) => keep(attrs.get(b.id))).length;
const nodes = [...data.nodes.values()].filter((n) => n.path.length);

console.log(
  JSON.stringify(
    {
      snapshot: published.datasetVersion,
      csvRows: published.totalRows,
      products: published.totalProducts,
      beansWithFlavorTags: data.beans.length,
      originsWith50Beans: origins.length,
      beansInThoseOrigins: count((a) => a.origin),
      beansWithKnownRoast: count((a) => a.roast),
      beansWithOriginAndRoast: count((a) => a.origin && a.roast),
      flavorNodes: nodes.length,
      flavorLeaves: nodes.filter((n) => !n.children.length).length,
      origins,
    },
    null,
    2,
  ),
);
