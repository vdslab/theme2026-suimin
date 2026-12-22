import { useEffect, useMemo, useRef, useState } from "react";
import { translateCountry } from "../lib/countryNames";
import { getFlavorColor } from "../lib/flavorColorUtils";
import { flavorNodeName } from "../lib/flavorJapanese";
import {
  buildMatrix,
  matrixGroupNotes,
  matrixOrders,
  plainColor,
  UNCERTAINTY_JA,
  VSUP_BINS,
  vsupColor,
} from "../lib/flavorMatrix";
import { formatBags } from "../lib/flavorStats";
import { sunburstHierarchy } from "../lib/sunburstLayout";

// Rows with fewer tagged beans than this are left out of the table.
const MIN_ROW_BEANS = 20;
const SIZES = {
  mid: { cw: 34, rh: 26, font: 12.5 },
  leaf: { cw: 22, rh: 17, font: 11.5 },
  // Flavors across, origins down (transpose).
  midT: { cw: 36, rh: 24, font: 12.5 },
  leafT: { cw: 20, rh: 20, font: 11.5 },
};
// Room for the row labels (labw), the slanted column labels (top) and the
// group notes on the right (noteW) and below (noteH).
const FRAME = { labw: 150, top: 84, noteW: 170, noteH: 48 };
const FRAME_T = { labw: 100, top: 112, noteW: 130, noteH: 48 };
const RAMP = Array.from({ length: 17 }, (_, s) => -2 + s / 4);

// Rows in the sunburst's (SCA wheel) order: middle categories ("mid") or
// individual flavors ("leaf").
export function matrixRows(data, level) {
  const root = sunburstHierarchy(data.root);
  const nodes =
    level === "mid"
      ? root.descendants().filter((n) => n.depth === 2)
      : root.leaves();
  return nodes
    .map((n) => n.data)
    .filter((n) => n.path.length >= 2 && n.beanIds.size >= MIN_ROW_BEANS);
}

export function useFlavorMatrix(data, attributes, level = "mid") {
  return useMemo(() => {
    const matrix = buildMatrix(data, attributes, matrixRows(data, level));
    const orders = matrixOrders(matrix, {
      rowGroups: level === "mid" ? 4 : 5,
      columnGroups: 4,
    });
    return {
      matrix,
      orders,
      notes: matrixGroupNotes(matrix, orders.similar, {
        name: rowLabel,
        origin: translateCountry,
      }),
    };
  }, [data, attributes, level]);
}

const rowLabel = (node) => flavorNodeName(node.path);

export function MatrixLegend({ color }) {
  if (color === "plain") {
    return (
      <svg
        width="280"
        height="34"
        viewBox="0 0 280 34"
        role="img"
        aria-label="凡例：全体平均の4分の1以下から4倍以上"
      >
        {RAMP.map((v, s) => (
          <rect
            key={v}
            x={s * 15}
            y="2"
            width="15"
            height="12"
            fill={plainColor(v)}
          />
        ))}
        <text x="0" y="28" className="leg">
          平均の1/4以下
        </text>
        <text x={8 * 15 + 7.5} y="28" textAnchor="middle" className="leg">
          平均
        </text>
        <text x="255" y="28" textAnchor="end" className="leg">
          4倍以上
        </text>
      </svg>
    );
  }
  const LW = 168;
  const X0 = 72;
  return (
    <svg
      width="280"
      height="66"
      viewBox="0 0 280 66"
      role="img"
      aria-label="凡例：不確かなほど色の段階が減り、薄くなる"
    >
      {VSUP_BINS.map((nb, level) => (
        <g key={nb}>
          {Array.from({ length: nb }, (_, b) => -2 + ((b + 0.5) * 4) / nb).map(
            (center, b) => (
              <rect
                key={center}
                x={X0 + (b * LW) / nb}
                y={2 + level * 12}
                width={LW / nb}
                height="11"
                fill={vsupColor(center, level)}
              />
            ),
          )}
          <text x={X0 - 6} y={11 + level * 12} textAnchor="end" className="leg">
            {UNCERTAINTY_JA[level]}
          </text>
        </g>
      ))}
      <text x={X0} y="62" className="leg">
        平均の1/4以下
      </text>
      <text x={X0 + LW / 2} y="62" textAnchor="middle" className="leg">
        平均
      </text>
      <text x={X0 + LW} y="62" textAnchor="end" className="leg">
        4倍以上
      </text>
    </svg>
  );
}

export function describeCell(matrix, i, j) {
  const c = matrix.cells[i][j];
  return `${translateCountry(matrix.origins[j])} × ${rowLabel(matrix.rows[i])}：${c.t.toLocaleString()}件中${c.k}件（10杯中${formatBags(c.p)}杯）、全体平均の${c.ratio.toFixed(2)}倍、確かさ：${UNCERTAINTY_JA[c.level]}`;
}

// One flavor label: the category swatch and the name. Clicking selects it.
function FlavorLabel({ node, active, onSelect, swatch, text, font }) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the label selects the flavor; the sunburst offers keyboard selection
    <g
      onClick={() => onSelect?.(node.id)}
      style={onSelect ? { cursor: "pointer" } : undefined}
    >
      <rect
        {...swatch}
        width="8"
        height="8"
        rx="2"
        fill={getFlavorColor(node.path.slice(0, 1))}
      />
      <text {...text} fontSize={font} className={active ? "row active" : "row"}>
        {rowLabel(node)}
      </text>
    </g>
  );
}

// transpose: flavors across and origins down, so a long list of flavors uses
// the width of the screen instead of its height.
export default function FlavorMatrix({
  matrix,
  orders,
  notes,
  level = "mid",
  order = "similar",
  color = "vsup",
  transpose = false,
  selectedId,
  onSelectRow,
  onHover,
  // Optional: origins can be chosen too (label or cell), and the chosen one is
  // marked like the chosen flavor. focus is the chosen cell [flavor, origin].
  selectedOrigin = null,
  focus = null,
  onSelectOrigin,
  onSelectCell,
  // "center" keeps the table in the middle when it is narrower than its box.
  align = "start",
}) {
  const [hover, setHover] = useState(null);
  const svgRef = useRef(null);
  // How far the table is scrolled, in SVG units (used by the phone styles).
  useEffect(() => {
    const svg = svgRef.current;
    const box = svg?.closest(".flavor-matrix-scroll");
    if (!box) return;
    const follow = () => {
      const scale = svg.getScreenCTM()?.a || 1;
      svg.style.setProperty("--sx", `${box.scrollLeft / scale}px`);
    };
    box.addEventListener("scroll", follow, { passive: true });
    return () => box.removeEventListener("scroll", follow);
  }, []);
  const similar = order === "similar";
  // Group names are optional: the evaluation page leaves them out.
  const named = similar && notes != null;
  const o = orders[order];
  const { cw, rh, font } =
    SIZES[transpose ? `${level}T` : level] ?? SIZES[level];
  const { labw, top: frameTop, noteW, noteH } = transpose ? FRAME_T : FRAME;
  // Slanted column labels need only as much room as the longest one, so the
  // table grows when the labels are short (mid level).
  const top = transpose
    ? Math.min(
        frameTop,
        Math.ceil(
          17 +
            Math.max(
              ...matrix.rows.map((n) => Array.from(rowLabel(n)).length),
            ) *
              font *
              Math.sin((55 * Math.PI) / 180) +
            8,
        ),
      )
    : frameTop;
  // Both axes in table terms: R goes down, C goes across.
  const { R, C } = useMemo(() => {
    // A gap between groups: SCA categories in wheel order, clusters otherwise.
    const flavors = {
      order: o.rows,
      group: (i) => (similar ? o.rowGroups.get(i) : matrix.rows[i].path[0]),
      notes: notes?.rows ?? [],
    };
    const origins = {
      order: o.cols,
      group: (j) => (similar ? o.colGroups.get(j) : 0),
      notes: notes?.cols ?? [],
    };
    return transpose ? { R: origins, C: flavors } : { R: flavors, C: origins };
  }, [matrix, o, notes, similar, transpose]);
  const layout = useMemo(() => {
    const rowY = [];
    let y = top;
    R.order.forEach((r, p) => {
      if (p && R.group(r) !== R.group(R.order[p - 1])) y += 8;
      rowY[r] = y;
      y += rh;
    });
    const colX = [];
    let x = labw;
    C.order.forEach((c, p) => {
      if (p && C.group(c) !== C.group(C.order[p - 1])) x += 8;
      colX[c] = x;
      x += cw;
    });
    return { rowY, colX, gridR: x, gridB: y };
  }, [R, C, cw, rh, top, labw]);
  const { rowY, colX, gridR, gridB } = layout;
  // The notes on the right are as long as the names in them (11.5px a
  // character), so the frame grows when a note does not fit.
  const noteChars = Math.max(
    0,
    ...R.notes.flatMap((g) => g.lines.map((line) => Array.from(line).length)),
  );
  // Without notes, leave room for the last slanted column label.
  const W = gridR + (named ? Math.max(noteW, 20 + noteChars * 11.5) : 72);
  const H = gridB + (named ? noteH : 6);
  // Cells are [flavor, origin] everywhere outside this component.
  const ij = (r, c) => (transpose ? [c, r] : [r, c]);
  const rc = ([i, j]) => (transpose ? [j, i] : [i, j]);
  const setCell = (cell) => {
    setHover(cell);
    onHover?.(cell);
  };
  const originName = (j) => translateCountry(matrix.origins[j]);
  const originStyle = onSelectOrigin ? { cursor: "pointer" } : undefined;
  const pickOrigin = (j) => onSelectOrigin?.(j);
  const noteText = (g) => (transpose ? g.lines.join("") : g.lines[0]);
  const hoverRC = hover && rc(hover);
  return (
    <svg
      ref={svgRef}
      className="flavor-matrix"
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      style={{ "--w": W, "--h": H }}
      preserveAspectRatio={`${align === "center" ? "xMid" : "xMin"}YMin meet`}
      role="img"
      aria-label={`味と産地の早見表（${similar ? "似ている順" : "ホイール順"}、${color === "vsup" ? "不確かさを込めた配色" : "普通の配色"}）`}
      onMouseLeave={() => setCell(null)}
    >
      {C.order.map((c) => {
        if (!transpose)
          return (
            <g key={c}>
              {c === selectedOrigin && (
                <rect
                  x={colX[c]}
                  y="0"
                  width={cw}
                  height={gridB}
                  fill="#6f4e37"
                  opacity="0.12"
                />
              )}
              {/* biome-ignore lint/a11y/noStaticElementInteractions: the origin label opens the origin detail; cells do the same */}
              <text
                className={c === selectedOrigin ? "col active" : "col"}
                fontSize={font}
                transform={`translate(${colX[c] + cw / 2 + 4},${top - 6}) rotate(-55)`}
                onClick={() => pickOrigin(c)}
                style={originStyle}
              >
                {originName(c)}
              </text>
            </g>
          );
        const node = matrix.rows[c];
        const active = node.id === selectedId;
        return (
          <g key={node.id}>
            {active && (
              <rect
                x={colX[c]}
                y="0"
                width={cw}
                height={gridB}
                fill="#6f4e37"
                opacity="0.12"
              />
            )}
            <FlavorLabel
              node={node}
              active={active}
              onSelect={onSelectRow}
              font={font}
              swatch={{ x: colX[c] + cw / 2 - 4, y: top - 12 }}
              text={{
                transform: `translate(${colX[c] + cw / 2 + 3},${top - 17}) rotate(-55)`,
              }}
            />
          </g>
        );
      })}
      {R.order.map((r) => {
        const node = transpose ? null : matrix.rows[r];
        const active = node ? node.id === selectedId : r === selectedOrigin;
        return (
          <g key={node?.id ?? r}>
            {active && (
              <rect
                x="0"
                y={rowY[r]}
                width={gridR}
                height={rh}
                fill="#6f4e37"
                opacity="0.12"
              />
            )}
            {C.order.map((c) => {
              const [i, j] = ij(r, c);
              const cell = matrix.cells[i][j];
              return (
                // biome-ignore lint/a11y/noStaticElementInteractions: cells mirror the flavor label and the hover readout
                <rect
                  key={c}
                  x={colX[c] + 1}
                  y={rowY[r] + 1}
                  width={cw - 2}
                  height={rh - 2}
                  rx="3"
                  fill={
                    color === "vsup"
                      ? vsupColor(cell.v, cell.level)
                      : plainColor(cell.v)
                  }
                  onMouseEnter={() => setCell([i, j])}
                  onClick={() => {
                    setCell([i, j]);
                    if (onSelectCell) onSelectCell(i, j);
                    else onSelectRow?.(matrix.rows[i].id);
                  }}
                  style={{ cursor: "pointer" }}
                />
              );
            })}
          </g>
        );
      })}
      {named &&
        R.notes.map((g) => {
          const ys = g.members.map((r) => rowY[r]);
          const y0 = Math.min(...ys);
          const y1 = Math.max(...ys) + rh;
          const lines = transpose ? [noteText(g)] : g.lines;
          return (
            <g key={`r${g.id}`} className="group-note">
              <path d={`M${gridR + 6},${y0 + 2}h5V${y1 - 2}h-5`} fill="none" />
              <text x={gridR + 16} y={(y0 + y1) / 2 + (lines[1] ? -2 : 4)}>
                {lines[0]}
              </text>
              {lines[1] && (
                <text x={gridR + 16} y={(y0 + y1) / 2 + 12}>
                  {lines[1]}
                </text>
              )}
            </g>
          );
        })}
      {named &&
        C.notes.map((g, q) => {
          const xs = g.members.map((c) => colX[c]);
          const x0 = Math.min(...xs);
          const x1 = Math.max(...xs) + cw;
          return (
            <g key={`c${g.id}`} className="group-note">
              <path d={`M${x0 + 2},${gridB + 6}v5H${x1 - 2}v-5`} fill="none" />
              {/* neighbouring notes alternate rows so narrow groups do not collide */}
              <text
                x={(x0 + x1) / 2}
                y={gridB + 24 + (q % 2) * 15}
                textAnchor="middle"
              >
                {noteText(g)}
              </text>
            </g>
          );
        })}
      {focus &&
        (() => {
          const [r, c] = rc(focus);
          return (
            <rect
              x={colX[c] - 1.5}
              y={rowY[r] - 1.5}
              width={cw + 3}
              height={rh + 3}
              rx="4"
              fill="none"
              stroke="#2a211b"
              strokeWidth="2"
              pointerEvents="none"
            />
          );
        })()}
      {hoverRC && (
        <g pointerEvents="none">
          <rect
            x={labw}
            y={rowY[hoverRC[0]]}
            width={gridR - labw}
            height={rh}
            fill="none"
            stroke="#6f4e37"
          />
          <rect
            x={colX[hoverRC[1]]}
            y={top}
            width={cw}
            height={gridB - top}
            fill="none"
            stroke="#6f4e37"
          />
          <rect
            x={colX[hoverRC[1]] - 1.5}
            y={rowY[hoverRC[0]] - 1.5}
            width={cw + 3}
            height={rh + 3}
            rx="4"
            fill="none"
            stroke="#2a211b"
            strokeWidth="2"
          />
        </g>
      )}
      {/* Drawn last: on phones the names stay at the left edge over the cells.
          The backing runs the full height, so names and notes of columns that
          slid under it are hidden too. */}
      <g className="row-labels">
        <rect className="row-labels-bg" x="0" y="0" width={labw} height={H} />
        {R.order.map((r) => {
          const node = transpose ? null : matrix.rows[r];
          const active = node ? node.id === selectedId : r === selectedOrigin;
          return (
            <g key={node?.id ?? r}>
              {node ? (
                <FlavorLabel
                  node={node}
                  active={active}
                  onSelect={onSelectRow}
                  font={font}
                  swatch={{ x: 2, y: rowY[r] + rh / 2 - 4 }}
                  text={{ x: 16, y: rowY[r] + rh / 2 + font * 0.36 }}
                />
              ) : (
                // biome-ignore lint/a11y/noStaticElementInteractions: the origin label opens the origin detail; cells do the same
                <text
                  x="4"
                  y={rowY[r] + rh / 2 + font * 0.36}
                  fontSize={font}
                  className={active ? "row active" : "row"}
                  onClick={() => pickOrigin(r)}
                  style={originStyle}
                >
                  {originName(r)}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

// One line under the heading while a cell is hovered; the counts and certainty are in the
// origin detail and the cell's color.
export function describeCellShort(matrix, i, j) {
  const c = matrix.cells[i][j];
  return `${translateCountry(matrix.origins[j])} × ${rowLabel(matrix.rows[i])}：10杯中${formatBags(c.p)}杯（平均の${c.ratio.toFixed(1)}倍）`;
}
