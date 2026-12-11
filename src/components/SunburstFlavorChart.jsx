import { partition } from "d3-hierarchy";
import { arc } from "d3-shape";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  flavorColorTheme,
  getFlavorAppearance,
} from "../lib/flavorColorUtils.js";
import { pathId } from "../lib/flavorData.js";
import { flavorNodeName, flavorPath } from "../lib/flavorJapanese";
import { flavorCharacter, KIND_JA } from "../lib/flavorStats.js";
import { sunburstLabelLines } from "../lib/sunburstLabels.js";
import {
  sunburstHierarchy,
  sunburstLabel,
  sunburstNodeForId,
  sunburstRadius,
} from "../lib/sunburstLayout.js";

// Character ring outside the leaves: the arc is split by roast's share of what
// roast and origin explain (green = origin, brown = roast), and its thickness
// is how much they explain together (0-30%, linear). Flavors found anywhere
// (under 3% in total) get a thin grey arc, since their split means little.
const RING_MAX = 30;
const RING_GAP = 4;
const RING_TOTAL_MAX = 30;
const RING_MIN = 1.5;
// Thickness in px (the SVG is drawn 1 unit = 1 px), shared with the legend.
const ringThickness = (total) =>
  RING_MIN +
  (Math.min(total, RING_TOTAL_MAX) / RING_TOTAL_MAX) * (RING_MAX - RING_MIN);
const RING_SAMPLES = [3, 10, 30];
export const RING_COLORS = {
  origin: "#4f8a7a",
  roast: "#9a5a32",
  weak: "#c9bba8",
};
const ringCharacter = (node) =>
  flavorCharacter(node.id) ??
  (node.path.length === 2
    ? flavorCharacter(pathId([...node.path, node.path.at(-1)]))
    : null);

export default function SunburstFlavorChart({
  data,
  selectedIds = [],
  onSelect,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const viewportRef = useRef(null);
  const clipPrefix = useId();
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = viewportRef.current;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setViewport({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const radius = sunburstRadius(viewport.width, viewport.height);
  const wheelRadius = Math.max(0, radius - RING_MAX - RING_GAP);
  const { root, shape, ring } = useMemo(() => {
    const root = sunburstHierarchy(data.root);
    partition().size([2 * Math.PI, wheelRadius])(root);
    const shape = arc()
      .startAngle((n) => n.x0)
      .endAngle((n) => n.x1)
      .padAngle(0.008)
      .padRadius(wheelRadius / 2)
      .innerRadius((n) => n.y0 + 1)
      .outerRadius((n) => n.y1 - 1);
    const ringArc = arc()
      .padAngle(0.008)
      .padRadius(wheelRadius / 2)
      .innerRadius(wheelRadius + RING_GAP);
    const ring = root
      .leaves()
      .filter((n) => n.value)
      .flatMap((n) => {
        const c = ringCharacter(n.data);
        if (!c) return [];
        const total = c.roast + c.origin;
        const outer = wheelRadius + RING_GAP + ringThickness(total);
        const share = (c.shareLo + c.shareHi) / 200;
        const mid = n.x0 + (n.x1 - n.x0) * (1 - share);
        const title = `${flavorNodeName(n.data.path)}（${KIND_JA[c.kind]}）\n産地で説明できる ${c.origin}% ／ 焙煎で説明できる ${c.roast}%`;
        const part = (key, x0, x1, fill) => ({
          key: `${n.data.id}-${key}`,
          id: n.data.id,
          d: ringArc.outerRadius(outer)({ startAngle: x0, endAngle: x1 }),
          fill,
          title,
        });
        return c.kind === "weak"
          ? [part("weak", n.x0, n.x1, RING_COLORS.weak)]
          : [
              part("origin", n.x0, mid, RING_COLORS.origin),
              part("roast", mid, n.x1, RING_COLORS.roast),
            ];
      });
    return { root, shape, ring };
  }, [data, wheelRadius]);
  const selected = sunburstNodeForId(root, selectedIds.at(-1))?.data;
  return (
    <>
      {/* Hidden (not removed) before anything is chosen, so the wheel does not jump. */}
      <nav
        className="flavor-breadcrumb"
        aria-label="選択中の味の階層"
        style={selected ? undefined : { visibility: "hidden" }}
      >
        <span>選択中</span>
        <ol>
          {selected?.path.map((_, index) => (
            <li key={pathId(selected.path.slice(0, index + 1))}>
              {index === selected.path.length - 1 ? (
                <span aria-current="location">
                  {flavorNodeName(selected.path.slice(0, index + 1))}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onSelect(pathId(selected.path.slice(0, index + 1)))
                  }
                >
                  {flavorNodeName(selected.path.slice(0, index + 1))}
                </button>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="flavor-wheel-viewport" ref={viewportRef}>
        {radius > 0 && (
          <svg
            className="flavor-wheel"
            style={{
              width: viewport.width,
              height: viewport.height,
            }}
            viewBox={`${-viewport.width / 2} ${-viewport.height / 2} ${viewport.width} ${viewport.height}`}
            aria-label="味の階層。各セグメントをクリックして選択"
          >
            {root
              .descendants()
              .filter((n) => n.depth && n.value)
              .map((n, index) => {
                const label = sunburstLabel(n, sunburstLabelLines(n.data.path));
                const clipId = `${clipPrefix}-arc-${index}`;
                const active = selectedIds.includes(n.data.id);
                const appearance = getFlavorAppearance(n.data.path, {
                  hovered: hoveredId === n.data.id,
                  selected: active,
                });
                return (
                  <g key={n.data.id}>
                    <defs>
                      <clipPath id={clipId}>
                        <path d={shape(n)} />
                      </clipPath>
                    </defs>
                    <path
                      d={shape(n)}
                      fill={appearance.fill}
                      fillOpacity={1}
                      stroke={appearance.stroke}
                      strokeWidth={appearance.strokeWidth}
                      vectorEffect="non-scaling-stroke"
                      role="button"
                      tabIndex={0}
                      aria-label={`${flavorPath(n.data.path)}: ${n.data.beanIds.size}件`}
                      onMouseEnter={() => setHoveredId(n.data.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onFocus={() => setHoveredId(n.data.id)}
                      onBlur={() => setHoveredId(null)}
                      aria-pressed={active}
                      onClick={() => onSelect(n.data.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelect(n.data.id);
                        }
                      }}
                    >
                      <title>
                        {flavorPath(n.data.path)}
                        {"\n"}
                        {n.data.beanIds.size}件 · クリックで選択
                      </title>
                    </path>
                    {label.visible && (
                      <g clipPath={`url(#${clipId})`}>
                        <text
                          pointerEvents="none"
                          transform={label.transform}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill={appearance.label}
                          fontSize={label.fontSize}
                        >
                          {label.lines.map((line, lineIndex) => (
                            <tspan
                              key={lineIndex}
                              x="0"
                              dy={
                                lineIndex === 0
                                  ? -(label.lines.length - 1) *
                                    label.fontSize *
                                    0.6
                                  : label.fontSize * 1.2
                              }
                            >
                              {line}
                            </tspan>
                          ))}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            <g className="flavor-character-ring">
              {ring.map((r) => (
                // biome-ignore lint/a11y/noStaticElementInteractions: mirrors the segment it belongs to
                <path
                  key={r.key}
                  d={r.d}
                  fill={r.fill}
                  opacity={!hoveredId || hoveredId === r.id ? 1 : 0.45}
                  onMouseEnter={() => setHoveredId(r.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSelect(r.id)}
                >
                  <title>{r.title}</title>
                </path>
              ))}
            </g>
            <circle r={root.y1 - 3} fill={flavorColorTheme.center} />
            <text
              textAnchor="middle"
              y="-5"
              fill={flavorColorTheme.darkText}
              fontSize={Math.min(13, root.y1 / 5)}
            >
              味の全体像
            </text>
            <text
              textAnchor="middle"
              y="14"
              fill={flavorColorTheme.mutedText}
              fontSize={Math.min(10, root.y1 / 6)}
            >
              {data.beans.length.toLocaleString()}件の豆
            </text>
          </svg>
        )}
      </div>
      <div className="flavor-ring-key" aria-hidden="true">
        <span>外周の帯：</span>
        <span>
          <i style={{ background: RING_COLORS.origin }} />
          産地の分
        </span>
        <span>
          <i style={{ background: RING_COLORS.roast }} />
          焙煎の分
        </span>
        <span>
          <i style={{ background: RING_COLORS.weak }} />
          どこでも出会える
        </span>
        <span className="flavor-ring-scale">
          太さ＝決まりやすさ（焙煎＋産地）
          {RING_SAMPLES.map((t) => (
            <span key={t}>
              <b style={{ height: ringThickness(t) }} />
              {t}%
            </span>
          ))}
        </span>
      </div>
    </>
  );
}
