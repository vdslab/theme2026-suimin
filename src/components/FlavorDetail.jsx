import { useId, useMemo } from "react";
import { translateCountry } from "../lib/countryNames";
import { pathId } from "../lib/flavorData";
import { flavorNodeName, flavorPath } from "../lib/flavorJapanese";
import {
  adviceFor,
  CUP_NOTE,
  flavorCharacter,
  formatBags,
  KIND_JA,
  ROAST_JA,
  ROAST_LEVELS,
  shareBy,
  shareByOriginRoast,
} from "../lib/flavorStats";

export const ROAST_COLORS = {
  light: "#D49A5A",
  medium: "#9A5F34",
  dark: "#4A2C1D",
};
const levelLabel = (level) => ROAST_JA[level] ?? translateCountry(level);

// The sunburst collapses e.g. Sweet > Honey > Honey to Sweet > Honey.
export function characterForNode(node) {
  if (!node) return null;
  return (
    flavorCharacter(node.id) ??
    flavorCharacter(pathId([...node.path, node.path.at(-1)]))
  );
}

function Cup({ fill }) {
  const clip = useId();
  // Straight sides, so the filled height is proportional to the share.
  const body = "M5 7 L27 7 L27 26.5 Q27 28 25.5 28 L6.5 28 Q5 28 5 26.5 Z";
  return (
    <svg width="38" height="34" viewBox="0 0 36 32" aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <path d={body} />
        </clipPath>
      </defs>
      <path
        d="M27 11 Q33.5 10.5 33 15.5 Q32.5 20.5 27 20.5"
        fill="none"
        stroke="#6f4e37"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path d={body} fill="#fffbf3" />
      <rect
        x="0"
        y={28 - 21 * fill}
        width="36"
        height={21 * fill}
        fill="#A8452A"
        clipPath={`url(#${clip})`}
      />
      <path
        d={body}
        fill="none"
        stroke="#6f4e37"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M2 30.5 L30 30.5"
        stroke="#6f4e37"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TenBags({ p, label }) {
  const bags = p * 10;
  return (
    <div className="flavor-bags" role="img" aria-label={label}>
      {Array.from({ length: 10 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed ten bags
        <Cup key={i} fill={Math.max(0, Math.min(1, bags - i))} />
      ))}
    </div>
  );
}

const niceMax = (v) => [1, 2, 3, 5, 10].find((m) => m >= v) ?? 10;

// One row per level: dot at "bags out of 10", line for the 95% interval,
// dashed line for the overall rate. Rows with little data are faded.
// Labels are 11px; the column fits the longest one (パプアニューギニア is 9).
const labelColumn = (rows) =>
  Math.max(70, ...rows.map((r) => Array.from(r.label ?? "").length * 11 + 14));

function BagChart({ rows, base, onSelectRow }) {
  const labelWidth = labelColumn(rows);
  const max = niceMax(Math.max(base, ...rows.map((r) => r.hi)) * 10);
  const W = 420;
  const rowH = 24;
  const top = 6;
  const H = top + rows.length * rowH + 22;
  const x0 = labelWidth;
  const x1 = W - 70;
  const x = (bags) => x0 + (bags / max) * (x1 - x0);
  const ticks =
    max <= 3 ? [0, 1, 2, 3].filter((t) => t <= max) : [0, max / 2, max];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="flavor-bag-chart"
      role="img"
      aria-label="10杯中何杯かの図"
    >
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={x(t)}
            x2={x(t)}
            y1={top}
            y2={top + rows.length * rowH}
            stroke="#eadcc9"
          />
          <text x={x(t)} y={H - 6} textAnchor="middle" className="tick">
            {t}杯
          </text>
        </g>
      ))}
      <line
        x1={x(base * 10)}
        x2={x(base * 10)}
        y1={top - 2}
        y2={top + rows.length * rowH}
        stroke="#79634f"
        strokeDasharray="3 3"
      />
      {rows.map((r, i) => {
        const cy = top + i * rowH + rowH / 2;
        const color =
          r.color ??
          (r.signal === "hi"
            ? "#A8452A"
            : r.signal === "lo"
              ? "#3F7A80"
              : "#a39280");
        const clickable = Boolean(onSelectRow);
        const select = clickable ? () => onSelectRow(r.level) : undefined;
        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: origin rows open that origin in the matrix and support Enter/Space
          <g
            key={r.key ?? r.level}
            opacity={r.uncertain ? 0.35 : 1}
            className={clickable ? "is-clickable" : undefined}
            role={clickable ? "button" : undefined}
            tabIndex={clickable ? 0 : undefined}
            aria-label={
              clickable ? `${r.label}の味の傾向を早見表で見る` : undefined
            }
            onClick={select}
            onKeyDown={
              clickable
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectRow(r.level);
                    }
                  }
                : undefined
            }
          >
            <title>
              {`${r.label}：${r.t.toLocaleString()}件中${r.k}件（10杯中${formatBags(r.p)}杯、95%の範囲 ${formatBags(r.lo)}〜${formatBags(r.hi)}杯）${r.uncertain ? "。件数が少なく確かでない" : ""}${clickable ? "。クリックで早見表の産地傾向へ" : ""}`}
            </title>
            {clickable && (
              <rect
                x="0"
                y={cy - rowH / 2}
                width={W}
                height={rowH}
                rx="4"
                fill="transparent"
                className="row-hit"
              />
            )}
            {!r.inline && (
              <text
                x={labelWidth - 8}
                y={cy + 4}
                textAnchor="end"
                className="label"
              >
                {r.label}
              </text>
            )}
            <line
              x1={x(r.lo * 10)}
              x2={x(r.hi * 10)}
              y1={cy + (r.dy ?? 0)}
              y2={cy + (r.dy ?? 0)}
              stroke={color}
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.5"
            />
            <circle
              cx={x(r.p * 10)}
              cy={cy + (r.dy ?? 0)}
              r="4.5"
              fill={color}
            />
            {!r.inline && (
              <text x={W - 4} y={cy + 4} textAnchor="end" className="value">
                {formatBags(r.p)}杯
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function OriginRoastChart({ cross, onSelectOrigin }) {
  // One row per origin, three dots (light / medium / dark) on the same scale.
  const rows = cross.rows.flatMap((row) =>
    row.cells.map((c, q) => ({
      ...c,
      key: `${row.level}-${c.roast}`,
      level: row.level,
      label: translateCountry(row.level),
      color: ROAST_COLORS[c.roast],
      inline: true,
      dy: (q - 1) * 5,
      row: row.level,
    })),
  );
  // Collapse the three dots of an origin into one chart row.
  const grouped = cross.rows.map((row) => row.level);
  const max = niceMax(Math.max(cross.base, ...rows.map((r) => r.hi)) * 10);
  const W = 420;
  const rowH = 26;
  const top = 6;
  const H = top + grouped.length * rowH + 22;
  const labelWidth = labelColumn(
    grouped.map((level) => ({ label: translateCountry(level) })),
  );
  const x0 = labelWidth;
  const x1 = W - 12;
  const x = (bags) => x0 + (bags / max) * (x1 - x0);
  const ticks =
    max <= 3 ? [0, 1, 2, 3].filter((t) => t <= max) : [0, max / 2, max];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="flavor-bag-chart"
      role="img"
      aria-label="産地と焙煎度ごとの10杯中何杯かの図"
    >
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={x(t)}
            x2={x(t)}
            y1={top}
            y2={top + grouped.length * rowH}
            stroke="#eadcc9"
          />
          <text x={x(t)} y={H - 6} textAnchor="middle" className="tick">
            {t}杯
          </text>
        </g>
      ))}
      <line
        x1={x(cross.base * 10)}
        x2={x(cross.base * 10)}
        y1={top - 2}
        y2={top + grouped.length * rowH}
        stroke="#79634f"
        strokeDasharray="3 3"
      />
      {grouped.map((origin, i) => {
        const cy = top + i * rowH + rowH / 2;
        const label = translateCountry(origin);
        const clickable = Boolean(onSelectOrigin);
        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: origin rows open that origin in the matrix and support Enter/Space
          <g
            key={origin}
            className={clickable ? "is-clickable" : undefined}
            role={clickable ? "button" : undefined}
            tabIndex={clickable ? 0 : undefined}
            aria-label={
              clickable ? `${label}の味の傾向を早見表で見る` : undefined
            }
            onClick={clickable ? () => onSelectOrigin(origin) : undefined}
            onKeyDown={
              clickable
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectOrigin(origin);
                    }
                  }
                : undefined
            }
          >
            {clickable && (
              <rect
                x="0"
                y={cy - rowH / 2}
                width={W}
                height={rowH}
                rx="4"
                fill="transparent"
                className="row-hit"
              />
            )}
            <text
              x={labelWidth - 8}
              y={cy + 4}
              textAnchor="end"
              className="label"
            >
              {label}
            </text>
            {rows
              .filter((r) => r.row === origin && r.t > 0)
              .map((r) => (
                <g key={r.key} opacity={r.uncertain ? 0.3 : 1}>
                  <title>
                    {`${r.label} × ${ROAST_JA[r.roast]}：${r.t}件中${r.k}件（10杯中${formatBags(r.p)}杯）${r.uncertain ? "。件数が少なく確かでない" : ""}`}
                  </title>
                  <line
                    x1={x(r.lo * 10)}
                    x2={x(r.hi * 10)}
                    y1={cy + r.dy}
                    y2={cy + r.dy}
                    stroke={r.color}
                    strokeWidth="1.5"
                    opacity="0.45"
                  />
                  <circle
                    cx={x(r.p * 10)}
                    cy={cy + r.dy}
                    r="4"
                    fill={r.color}
                  />
                </g>
              ))}
          </g>
        );
      })}
    </svg>
  );
}

const ROAST_NOTE =
  "焙煎度が書かれた豆（全体の約4割）の中での値。チョコ系が多い店ほど焙煎度を書いているため、全体の割合としては偏っている。";

export default function FlavorDetail({
  data,
  attributes,
  node,
  onSelectOrigin,
}) {
  const stats = useMemo(() => {
    if (!node) return null;
    return {
      origin: shareBy(data, attributes, node, "origin"),
      roast: shareBy(data, attributes, node, "roast"),
      cross: shareByOriginRoast(data, attributes, node),
    };
  }, [data, attributes, node]);
  if (!node || !stats) {
    return (
      <div className="flavor-detail-empty">
        左の図から味を選ぶと、産地・焙煎度ごとに「10杯中何杯」その味に出会えるかを表示します。
      </div>
    );
  }
  const character = characterForNode(node);
  const kind = character?.kind ?? null;
  const name = flavorNodeName(node.path);
  const advice = adviceFor(
    kind ?? "both",
    name,
    stats.origin,
    stats.roast,
    levelLabel,
  );
  const originRows = stats.origin.rows
    .map((r) => ({ ...r, label: translateCountry(r.level) }))
    .sort((a, b) => b.p - a.p);
  const roastRows = stats.roast.rows.map((r) => ({
    ...r,
    label: ROAST_JA[r.level],
  }));
  const originChart = (
    <section className="flavor-detail-block">
      <h3>産地ごと</h3>
      <BagChart
        rows={originRows}
        base={stats.origin.base}
        onSelectRow={onSelectOrigin}
      />
    </section>
  );
  const roastChart = (
    <section className="flavor-detail-block">
      <h3>焙煎度ごと</h3>
      <p className="flavor-detail-note">{ROAST_NOTE}</p>
      <BagChart rows={roastRows} base={stats.roast.base} />
    </section>
  );
  const crossChart = (
    <section className="flavor-detail-block">
      <h3>産地 × 焙煎度</h3>
      <p className="flavor-detail-note">
        <span className="flavor-roast-key">
          {ROAST_LEVELS.map((r) => (
            <span key={r}>
              <i style={{ background: ROAST_COLORS[r] }} />
              {ROAST_JA[r]}
            </span>
          ))}
        </span>
        {ROAST_NOTE}
      </p>
      <OriginRoastChart cross={stats.cross} onSelectOrigin={onSelectOrigin} />
    </section>
  );
  const primary =
    kind === "origin"
      ? originChart
      : kind === "roast"
        ? roastChart
        : kind === "weak"
          ? null
          : crossChart;
  const secondary =
    kind === "origin"
      ? { roast: roastChart }
      : kind === "roast"
        ? { origin: originChart }
        : { origin: originChart, roast: roastChart };
  const pick = advice.pick;
  return (
    <div className="flavor-detail">
      <div className="flavor-detail-head">
        <span className="flavor-detail-path">
          {flavorPath(node.path.slice(0, -1)) || "大分類"}
        </span>
        <h3 className="flavor-detail-name">
          {name}
          <small>{node.beanIds.size.toLocaleString()}件の豆</small>
        </h3>
        <span className={`flavor-kind flavor-kind-${kind ?? "none"}`}>
          {kind ? KIND_JA[kind] : "味の性格は未分析（件数が少ない）"}
        </span>
      </div>
      <div className="flavor-advice">
        <p>
          {/* Keep "（10杯中2.6杯）" on one line. */}
          {advice.text.split(/(（[^）]*）)/).map((part, i) =>
            part.startsWith("（") ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed split of one sentence
              <span key={i} className="flavor-nowrap">
                {part}
              </span>
            ) : (
              part
            ),
          )}
        </p>
        <TenBags
          p={pick ? pick.p : stats.origin.base}
          label={`10杯中${formatBags(pick ? pick.p : stats.origin.base)}杯`}
        />
        <p className="flavor-detail-note">
          全体の平均は10杯中{formatBags(stats.origin.base)}杯。
          <br />
          {CUP_NOTE}
        </p>
      </div>
      {primary}
      <details className="flavor-detail-more">
        <summary>{primary ? "ほかの見方" : "産地・焙煎度ごとに見る"}</summary>
        {Object.entries(secondary).map(([key, chart]) => (
          <div key={key}>{chart}</div>
        ))}
      </details>
      <p className="flavor-detail-note">
        点は10杯中何杯、横線は95%の範囲、点線は全体の平均。薄い行は確かでない値です。
        {onSelectOrigin && "産地を押すと早見表でその産地の傾向が出ます。"}
      </p>
    </div>
  );
}
