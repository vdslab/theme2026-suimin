import { hierarchy } from "d3-hierarchy";

// Editorial sibling order follows the wheel clockwise from twelve o'clock.
// Keep catch-all fruit last and tea together beside the individual spices.
const siblingOrders = new Map([
  [
    JSON.stringify(["Fruity"]),
    ["Citrus Fruit", "Berry", "Dried Fruit", "Other Fruit"],
  ],
  [
    JSON.stringify(["Spices", "Spices"]),
    ["Black Tea", "Earl Grey", "Cinnamon", "Nutmeg", "Clove", "Cardamom"],
  ],
]);

function compareSunburstNodes(a, b) {
  const order = siblingOrders.get(JSON.stringify(a.parent.data.path));
  if (order) {
    const rank = (node) => {
      const index = order.indexOf(node.data.name);
      return index < 0 ? order.length : index;
    };
    const difference = rank(a) - rank(b);
    if (difference) return difference;
  }
  return b.value - a.value;
}

// Collapse only redundant third-level leaves in the display hierarchy.
// The source nodes and IDs stay intact for bean counts and network selection.
export function sunburstHierarchy(dataRoot) {
  const children = (node) => {
    const onlyChild = node.children[0];
    return node.path.length === 2 &&
      node.children.length === 1 &&
      onlyChild.name === node.name &&
      !onlyChild.children.length
      ? []
      : node.children;
  };
  return hierarchy(dataRoot, children)
    .sum((node) => (children(node).length ? 0 : 1))
    .sort(compareSunburstNodes);
}

export function sunburstNodeForId(root, id) {
  return root
    .descendants()
    .find(
      (node) =>
        node.data.id === id ||
        (!node.children && node.data.children.some((child) => child.id === id)),
    );
}

// Geometry uses viewport pixels, independently of flavor weights and counts.
export function sunburstRadius(width, height) {
  return Math.max(0, Math.min(width, height) / 2 - 12);
}

export function sunburstLabel(node, text) {
  const radius = (node.y0 + node.y1) / 2;
  const padding = Math.min(
    3,
    (node.y1 - node.y0) * 0.05,
    (node.x1 - node.x0) * radius * 0.06,
  );
  const halfAngle = Math.max(0, (node.x1 - node.x0) / 2 - 0.004);
  const angle = (((node.x0 + node.x1) / 2) * 180) / Math.PI;
  const lines = Array.isArray(text) ? text : [text];
  const characters = Math.max(...lines.map((line) => Array.from(line).length));
  let result = { visible: false, fontSize: 12, lines, transform: "" };
  if (!characters || halfAngle <= 0 || node.y1 - node.y0 <= 2) return result;
  const fit = (fontSize) => {
    const halfWidth = (characters * fontSize) / 2;
    const halfHeight = fontSize * (lines.length === 1 ? 0.75 : 1.2);
    for (const tangent of [false, true]) {
      const radial = tangent ? halfHeight : halfWidth;
      const angular = tangent ? halfWidth : halfHeight;
      // Always anchor at the sector's angular and radial midpoint.
      // Fit by changing orientation/font size rather than shifting the label.
      const near = radius - radial;
      const far = radius + radial;
      const rotation = tangent
        ? 90 + (angle > 90 && angle < 270 ? 180 : 0)
        : angle < 180
          ? 0
          : 180;
      const layout = {
        visible:
          near >= node.y0 + 1 + padding &&
          Math.hypot(far, angular) <= node.y1 - 1 - padding &&
          Math.atan2(angular + padding, near) <= halfAngle,
        fontSize,
        lines,
        transform:
          "rotate(" +
          (angle - 90) +
          ") translate(" +
          radius +
          ",0) rotate(" +
          rotation +
          ")",
      };
      if (layout.visible) return layout;
      result = layout;
    }
    return result;
  };
  for (const fontSize of [12, 11, 10]) {
    const layout = fit(fontSize);
    if (layout.visible) return layout;
  }
  // Adapt font size and orientation across viewport sizes so that labels remain
  // visible for all flavor tags, while impossible branch slivers stay hidden.
  const minFontSize = node.children?.length ? 2.5 : 0;
  let lower = minFontSize;
  let upper = 10;
  let best = result;
  for (let i = 0; i < 24; i++) {
    const fontSize = (lower + upper) / 2;
    const layout = fit(fontSize);
    if (layout.visible) {
      best = layout;
      lower = fontSize;
    } else upper = fontSize;
  }
  return best;
}

// Largest wheel radius that keeps every outer label inside the viewport.
// A label at angle a (clockwise from 12 o'clock) runs outward from
// wheel radius + offset for length px; its far end must stay within the box,
// with half its height on the perpendicular axis.
export function fitWheelRadius(width, height, labels, margin = 12) {
  let best = Infinity;
  for (const { angle, offset, length, halfHeight } of labels) {
    const ux = Math.abs(Math.sin(angle));
    const uy = Math.abs(Math.cos(angle));
    for (const [along, across, half] of [
      [ux, uy, width / 2],
      [uy, ux, height / 2],
    ]) {
      if (along < 1e-6) continue;
      best = Math.min(
        best,
        (half - margin - halfHeight * across) / along - offset - length,
      );
    }
  }
  return Math.max(0, best);
}
