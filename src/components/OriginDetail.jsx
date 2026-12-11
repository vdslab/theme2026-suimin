import { translateCountry } from "../lib/countryNames";
import { getFlavorColor } from "../lib/flavorColorUtils";
import { flavorNodeName } from "../lib/flavorJapanese";
import { UNCERTAINTY_JA, vsupColor, vsupValue } from "../lib/flavorMatrix";
import { formatBags } from "../lib/flavorStats";

const W = 340;
const LABEL_W = 104;
const VALUE_W = 52;
const ROW_H = 21;
const TOP = 26;
const X0 = LABEL_W + 6;
const X1 = W - VALUE_W - 6;
// log2 of the ratio to the average, clamped to [-2, 2] like the table.
const clamp = (v) => Math.max(-2, Math.min(2, v));
const x = (v) => X0 + ((clamp(v) + 2) / 4) * (X1 - X0);
const log2Ratio = (p, base) => (p > 0 && base ? Math.log2(p / base) : -2);
const TICKS = [
  [-2, "1/4"],
  [-1, "1/2"],
  [0, "平均"],
  [1, "2倍"],
  [2, "4倍"],
];

// Fairly certain flavors well above / below the average, strongest first.
function standouts(items, more) {
  return items
    .filter(
      (d) =>
        d.cell.level <= 1 && (more ? d.cell.ratio >= 1.4 : d.cell.ratio <= 0.7),
    )
    .sort((a, b) => (more ? b.cell.v - a.cell.v : a.cell.v - b.cell.v))
    .slice(0, 3)
    .map((d) => flavorNodeName(d.node.path));
}

// One origin seen across every flavor in the table: how many times the
// average each flavor is written for this origin's beans.
export default function OriginDetail({
  matrix,
  origin,
  focus,
  onSelectFlavor,
  onClose,
}) {
  const name = translateCountry(matrix.origins[origin]);
  const items = matrix.rows.map((node, i) => ({
    i,
    node,
    cell: matrix.cells[i][origin],
  }));
  // In the order the colors tell: a few uncertain beans do not put a flavor
  // on top. Very uncertain flavors go last, as their position says little.
  const shown = (c) => vsupValue(c.v, c.level);
  const sorted = [...items].sort(
    (a, b) =>
      (a.cell.level >= 3) - (b.cell.level >= 3) ||
      shown(b.cell) - shown(a.cell) ||
      b.cell.v - a.cell.v,
  );
  const more = standouts(items, true);
  const less = standouts(items, false);
  const beans = items[0]?.cell.t ?? 0;
  const f = focus == null ? null : items[focus];
  const H = TOP + sorted.length * ROW_H + 4;
  return (
    <div className="flavor-origin-detail" key={origin}>
      <div className="flavor-detail-top">
        <span className="flavor-origin-eyebrow">選んだ産地</span>
        <button
          type="button"
          className="flavor-detail-close"
          onClick={onClose}
          aria-label="産地の詳細を閉じる"
        >
          ×
        </button>
      </div>
      <h3 className="flavor-detail-name">
        {name}
        <small>{beans.toLocaleString()}件の豆</small>
      </h3>
      <div className="flavor-origin-summary">
        {more.length > 0 && (
          <p>
            <b>多く書かれる味</b>
            {more.join("・")}
          </p>
        )}
        {less.length > 0 && (
          <p>
            <b>少ない味</b>
            {less.join("・")}
          </p>
        )}
        {!more.length && !less.length && (
          <p>どの味も、全体の平均とはっきりした差はありません。</p>
        )}
      </div>
      {f && (
        <div className="flavor-origin-focus">
          <p>
            {name} × <b>{flavorNodeName(f.node.path)}</b>：
            {f.cell.t.toLocaleString()}
            袋中{f.cell.k}袋（10袋中{formatBags(f.cell.p)}
            袋）。全体の平均（10袋中
            {formatBags(f.cell.base)}袋）の{f.cell.ratio.toFixed(1)}
            倍、確かさ：{UNCERTAINTY_JA[f.cell.level]}
          </p>
          {onSelectFlavor && (
            <button type="button" onClick={() => onSelectFlavor(f.node.id)}>
              {flavorNodeName(f.node.path)}の詳細を見る →
            </button>
          )}
        </div>
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="flavor-origin-chart"
        role="img"
        aria-label={`${name}の豆に、それぞれの味が全体の平均の何倍書かれているかの図`}
      >
        {TICKS.map(([v, label]) => (
          <g key={v}>
            <line
              x1={x(v)}
              x2={x(v)}
              y1={TOP - 4}
              y2={H - 4}
              stroke={v ? "#eadcc9" : "#79634f"}
              strokeDasharray={v ? undefined : "3 3"}
            />
            <text x={x(v)} y={TOP - 9} textAnchor="middle" className="tick">
              {label}
            </text>
          </g>
        ))}
        <text x={W} y={TOP - 9} textAnchor="end" className="tick">
          10袋中
        </text>
        {sorted.map(({ i, node, cell }, r) => {
          const y = TOP + r * ROW_H;
          const cy = y + ROW_H / 2;
          const focused = i === focus;
          return (
            // biome-ignore lint/a11y/noStaticElementInteractions: the flavor name opens its detail; the sunburst offers keyboard selection
            <g
              key={node.id}
              onClick={() => onSelectFlavor?.(node.id)}
              style={onSelectFlavor ? { cursor: "pointer" } : undefined}
              className={focused ? "is-focus" : undefined}
            >
              {/* the whole row is the click target, highlighted when focused */}
              <rect
                x="0"
                y={y}
                width={W}
                height={ROW_H}
                rx="4"
                fill={focused ? "rgba(111,78,55,.12)" : "transparent"}
              />
              <rect
                x="2"
                y={cy - 4}
                width="8"
                height="8"
                rx="2"
                fill={getFlavorColor(node.path.slice(0, 1))}
              />
              <text x="15" y={cy + 4} className="label">
                {flavorNodeName(node.path)}
              </text>
              <line
                x1={x(log2Ratio(cell.lo, cell.base))}
                x2={x(log2Ratio(cell.hi, cell.base))}
                y1={cy}
                y2={cy}
                stroke="#b49c80"
              />
              <rect
                x={Math.min(x(0), x(cell.v))}
                y={cy - 6}
                width={Math.max(1.5, Math.abs(x(cell.v) - x(0)))}
                height="12"
                rx="2"
                fill={vsupColor(cell.v, cell.level)}
              />
              <text x={W - 2} y={cy + 4} textAnchor="end" className="value">
                {formatBags(cell.p)}袋
              </text>
            </g>
          );
        })}
      </svg>
      <p className="flavor-detail-note">
        棒は、{name}
        の豆にその味が書かれている割合が、全体の平均の何倍か（右が多い、左が少ない）。細い線は95%区間、薄い色や灰色は件数が少なく確かでない味です。
      </p>
    </div>
  );
}
