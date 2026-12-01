import { useState } from "react";
import { getFlavorColor } from "../lib/flavorColorUtils";
import { pathId } from "../lib/flavorData";
import { flavorName } from "../lib/flavorJapanese";
import { characterList, KIND_JA } from "../lib/flavorStats";

// Flavor character map (posts 9160, scripts/flavor_analysis.py #120).
// x = roast's share of what roast and origin explain together, drawn as its
// bootstrap 90% interval; y = how much they explain together (log scale).
// These are exactly the classification rules, so the regions are the kinds:
// under 3% in total → weak; interval entirely ≥ 50% → roast; entirely < 50%
// → origin; crossing the 50% line → both.
const W = 640;
const H = 470;
const M = { left: 50, right: 20, top: 34, bottom: 44 };
const Y_MIN = 0.7;
const Y_MAX = 50;
const WEAK_TOTAL = 3;
const X_TICKS = [0, 25, 50, 75, 100];
const Y_TICKS = [1, 3, 10, 30];

const sx = (share) => M.left + (share / 100) * (W - M.left - M.right);
const sy = (total) =>
  H -
  M.bottom -
  (Math.log(Math.max(Y_MIN, total) / Y_MIN) / Math.log(Y_MAX / Y_MIN)) *
    (H - M.top - M.bottom);

const KIND_ORDER = ["origin", "both", "roast", "weak"];
const radius = (n) => 3 + Math.sqrt(n) * 0.22;

function usePoints(data) {
  return characterList()
    .filter((c) => c.level === 3)
    .map((c) => ({
      ...c,
      id: pathId(c.path),
      name: flavorName(c.path.at(-1)),
      total: c.roast + c.origin,
      share: (c.shareLo + c.shareHi) / 2,
    }))
    .filter((c) => data.nodes.has(c.id))
    .sort((a, b) => b.n - a.n);
}

// Greedy label placement: larger flavors first; a label goes right of its
// point (left near the right edge) only if it does not overlap one already
// placed. Selected and hovered points always get one.
function placeLabels(points, forcedIds) {
  const placed = points.map((p) => {
    const r = radius(p.n);
    return [sx(p.share) - r, sy(p.total) - r, sx(p.share) + r, sy(p.total) + r];
  });
  const labels = new Map();
  const forced = points.filter((p) => forcedIds.includes(p.id));
  for (const p of [...forced, ...points]) {
    if (labels.has(p.id)) continue;
    const w = p.name.length * 10.5;
    const r = radius(p.n);
    const cx = sx(p.share);
    const cy = sy(p.total);
    const tries = [
      {
        x: cx + r + 3,
        anchor: "start",
        box: [cx + r + 3, cy - 7, cx + r + 3 + w, cy + 7],
      },
      {
        x: cx - r - 3,
        anchor: "end",
        box: [cx - r - 3 - w, cy - 7, cx - r - 3, cy + 7],
      },
    ];
    const fits = (b) =>
      b[0] > M.left &&
      b[2] < W - 2 &&
      !placed.some(
        (q) => b[0] < q[2] && q[0] < b[2] && b[1] < q[3] && q[1] < b[3],
      );
    const choice =
      tries.find((t) => fits(t.box)) ??
      (forcedIds.includes(p.id) ? tries[cx > W / 2 ? 1 : 0] : null);
    if (!choice) continue;
    placed.push(choice.box);
    labels.set(p.id, choice);
  }
  return labels;
}

export default function FlavorCharacterMap({ data, selectedId, onSelect }) {
  const [hovered, setHovered] = useState(null);
  const points = usePoints(data);
  const selectedNode = selectedId ? data.nodes.get(selectedId) : null;
  // A single-child middle node (Sweet > Honey) is drawn as its only child.
  const selectedPoint =
    selectedNode?.path.length === 2
      ? pathId([...selectedNode.path, selectedNode.path.at(-1)])
      : selectedId;
  const labels = placeLabels(points, [selectedPoint, hovered].filter(Boolean));
  const yWeak = sy(WEAK_TOTAL);
  const x50 = sx(50);
  const select = (id) => onSelect?.(id);
  const keySelect = (id) => (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      select(id);
    }
  };
  // Selected drawn last so it sits on top.
  const ordered = [
    ...points.filter((p) => p.id !== selectedPoint),
    ...points.filter((p) => p.id === selectedPoint),
  ];
  return (
    <div className="flavor-character-map">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="味の性格マップ。横は焙煎の取り分、縦は焙煎と産地で説明できる割合"
      >
        <rect
          x={M.left}
          y={M.top}
          width={x50 - M.left}
          height={yWeak - M.top}
          className="zone zone-origin"
        />
        <rect
          x={x50}
          y={M.top}
          width={W - M.right - x50}
          height={yWeak - M.top}
          className="zone zone-roast"
        />
        <rect
          x={M.left}
          y={yWeak}
          width={W - M.left - M.right}
          height={H - M.bottom - yWeak}
          className="zone zone-weak"
        />
        <line x1={x50} x2={x50} y1={M.top - 6} y2={yWeak} className="rule" />
        <line
          x1={M.left}
          x2={W - M.right}
          y1={yWeak}
          y2={yWeak}
          className="rule"
        />
        <text x={M.left + 8} y={M.top + 16} className="region region-origin">
          ← 産地で決まる味
        </text>
        <text
          x={W - M.right - 8}
          y={M.top + 16}
          textAnchor="end"
          className="region region-roast"
        >
          焙煎で決まる味 →
        </text>
        <text
          x={x50}
          y={M.top - 12}
          textAnchor="middle"
          className="region-note"
        >
          横棒が50%をまたぐ ＝ 両方が効く味
        </text>
        <text
          x={W - M.right - 8}
          y={H - M.bottom - 8}
          textAnchor="end"
          className="region region-weak"
        >
          どこでも出会える味（合計3%未満）
        </text>
        {X_TICKS.map((t) => (
          <g key={`x${t}`} className="axis">
            <line
              x1={sx(t)}
              x2={sx(t)}
              y1={H - M.bottom}
              y2={H - M.bottom + 4}
            />
            <text x={sx(t)} y={H - M.bottom + 16} textAnchor="middle">
              {t}%
            </text>
          </g>
        ))}
        {Y_TICKS.map((t) => (
          <g key={`y${t}`} className="axis">
            <line x1={M.left - 4} x2={M.left} y1={sy(t)} y2={sy(t)} />
            <text x={M.left - 7} y={sy(t) + 3} textAnchor="end">
              {t}%
            </text>
          </g>
        ))}
        <line
          x1={M.left}
          x2={W - M.right}
          y1={H - M.bottom}
          y2={H - M.bottom}
          className="axis-line"
        />
        <line
          x1={M.left}
          x2={M.left}
          y1={M.top}
          y2={H - M.bottom}
          className="axis-line"
        />
        <text
          x={(M.left + W - M.right) / 2}
          y={H - 8}
          textAnchor="middle"
          className="axis-title"
        >
          焙煎の取り分（焙煎と産地で説明できる分のうち、焙煎の分）
        </text>
        <text
          transform={`translate(14 ${(M.top + H - M.bottom) / 2}) rotate(-90)`}
          textAnchor="middle"
          className="axis-title"
        >
          決まりやすさ（焙煎＋産地） →
        </text>
        {ordered.map((p) => {
          const active = p.id === selectedPoint;
          const hot = active || p.id === hovered;
          const label = labels.get(p.id);
          const cy = sy(p.total);
          const color = getFlavorColor(p.path.slice(0, 1));
          return (
            // biome-ignore lint/a11y/useSemanticElements: SVG point acts as a button
            <g
              key={p.id}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`${p.name}：${KIND_JA[p.kind]}。焙煎の取り分${p.shareLo}〜${p.shareHi}%、決まりやすさ${p.total.toFixed(1)}%`}
              onClick={() => select(p.id)}
              onKeyDown={keySelect(p.id)}
              onMouseEnter={() => setHovered(p.id)}
              onMouseLeave={() => setHovered(null)}
              className={`point${active ? " active" : ""}`}
            >
              <title>
                {`${p.name}（${KIND_JA[p.kind]}）\n焙煎の取り分 ${p.shareLo}〜${p.shareHi}%\n焙煎で説明できる ${p.roast}% ／ 産地で説明できる ${p.origin}%\n焙煎度と産地が分かる豆のうち ${p.n}件`}
              </title>
              <line
                x1={sx(p.shareLo)}
                x2={sx(p.shareHi)}
                y1={cy}
                y2={cy}
                stroke={color}
                strokeOpacity={hot ? 0.9 : 0.22}
                strokeWidth={hot ? 3 : 1.5}
                strokeLinecap="round"
              />
              <circle
                cx={sx(p.share)}
                cy={cy}
                r={radius(p.n)}
                fill={color}
                fillOpacity={active ? 1 : 0.8}
                stroke={active ? "#2a211b" : "#fffbf3"}
                strokeWidth={active ? 2.5 : 1}
              />
              {label && (
                <text
                  x={label.x}
                  textAnchor={label.anchor}
                  y={cy + 4}
                  className={active ? "label active" : "label"}
                >
                  {p.name}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="flavor-character-list">
        {KIND_ORDER.map((kind) => {
          const items = points.filter((p) => p.kind === kind);
          return (
            <section key={kind}>
              <h4>
                <span className={`flavor-kind flavor-kind-${kind}`}>
                  {KIND_JA[kind]}
                </span>
                <small>{items.length}</small>
              </h4>
              <ul>
                {items.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-pressed={p.id === selectedPoint}
                      onClick={() => select(p.id)}
                      onMouseEnter={() => setHovered(p.id)}
                      onMouseLeave={() => setHovered(null)}
                    >
                      <i
                        style={{
                          background: getFlavorColor(p.path.slice(0, 1)),
                        }}
                      />
                      {p.name}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="flavor-note">
        点は味（大きさは件数、色は大分類）、横棒は焙煎の取り分の90%の範囲。「説明できる割合」は、焙煎度（または産地）を知ると、その味が書かれているかをどれだけ当てやすくなるか（不確実性係数）。焙煎度と産地の両方が分かる豆で計算しています。
      </p>
    </div>
  );
}
