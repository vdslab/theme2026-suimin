import { partition } from "d3-hierarchy";
import { arc } from "d3-shape";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePinchZoom } from "../hooks/usePinchZoom.js";
import { translateCountry } from "../lib/countryNames.js";
import {
  flavorColorTheme,
  getFlavorAppearance,
} from "../lib/flavorColorUtils.js";
import { pathId } from "../lib/flavorData.js";
import { flavorNodeName, flavorPath } from "../lib/flavorJapanese";
import {
  beanAttributes,
  dominantLevel,
  flavorCharacter,
  formatBags,
  KIND_JA,
  ROAST_JA,
} from "../lib/flavorStats.js";
import { sunburstLabelLines } from "../lib/sunburstLabels.js";
import {
  fitWheelRadius,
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
const RING_LABEL_GAP = 5;
const RING_LABEL_MIN_RADIUS = 160;
const RING_LABEL_EDGE = 4;
// The wheel's size on phones at zoom 1 (as in the stylesheet), in px.
const PHONE_WHEEL = 680;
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
export const RING_LABEL_COLORS = {
  origin: "#2f5b50",
  roast: "#6f3a1f",
};
// Long names run far outward and would shrink the wheel, so they wrap.
const RING_LABEL_LINES = {
  パプアニューギニア: ["パプア", "ニューギニア"],
};
const ringLabelLines = (text) => RING_LABEL_LINES[text] ?? [text];
// Width of a ring label line in the viewport's font, so the wheel is sized to
// the real text rather than a 1em-per-character guess.
let measureContext;
const textWidth = (text, fontSize, element) => {
  measureContext ??= document.createElement("canvas").getContext("2d");
  const style = element ? getComputedStyle(element) : null;
  measureContext.font = `700 ${fontSize}px ${style?.fontFamily ?? "sans-serif"}`;
  return measureContext.measureText(text).width;
};
const ringCharacter = (node) =>
  flavorCharacter(node.id) ??
  (node.path.length === 2
    ? flavorCharacter(pathId([...node.path, node.path.at(-1)]))
    : null);

export default function SunburstFlavorChart({
  data,
  attributes,
  selectedIds = [],
  onSelect,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const viewportRef = useRef(null);
  const scrollRef = useRef(null);
  const clipPrefix = useId();
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  // Re-measure label widths once the web font has replaced the fallback.
  const [, setFontsLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    document.fonts?.ready.then(() => active && setFontsLoaded(true));
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const element = viewportRef.current;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setViewport((v) =>
        v.width === width && v.height === height ? v : { width, height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // On phones two fingers zoom the wheel. The new size is set before the frame
  // is painted, so the wheel is redrawn at once rather than a frame later.
  const zoom = usePinchZoom(scrollRef, viewportRef, PHONE_WHEEL);
  useLayoutEffect(() => {
    if (!window.matchMedia("(max-width: 640px)").matches) return;
    const size = PHONE_WHEEL * zoom;
    setViewport((v) =>
      v.width === size && v.height === size ? v : { width: size, height: size },
    );
  }, [zoom]);
  // Start from the middle of the wheel when it is larger than the screen.
  const centered = useRef(false);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !viewport.width || centered.current) return;
    centered.current = true;
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
  }, [viewport.width]);
  const resolvedAttributes = useMemo(
    () => attributes ?? beanAttributes(data.beans),
    [attributes, data.beans],
  );
  const radius = sunburstRadius(viewport.width, viewport.height);
  // Leaf angles do not depend on the radius, so the ring and its labels are
  // worked out first and the wheel is then sized to keep every label in view.
  const ringItems = useMemo(() => {
    const root = sunburstHierarchy(data.root);
    partition().size([2 * Math.PI, 1])(root);
    const items = [];
    for (const n of root.leaves().filter((leaf) => leaf.value)) {
      const c = ringCharacter(n.data);
      if (!c) continue;
      const share = (c.shareLo + c.shareHi) / 200;
      const dominant = dominantLevel(data, resolvedAttributes, n.data, c.kind);
      const dominantText = dominant
        ? dominant.kind === "origin"
          ? translateCountry(dominant.level)
          : ROAST_JA[dominant.level]
        : null;
      const dominantNote = dominantText
        ? `\n最も見つかりやすい${dominant.kind === "origin" ? "産地" : "焙煎度"}：${dominantText}（10杯中${formatBags(dominant.p)}杯）`
        : "";
      items.push({
        id: n.data.id,
        x0: n.x0,
        x1: n.x1,
        mid: n.x0 + (n.x1 - n.x0) * (1 - share),
        weak: c.kind === "weak",
        thickness: ringThickness(c.roast + c.origin),
        label: dominantText && {
          lines: ringLabelLines(dominantText),
          fill: RING_LABEL_COLORS[dominant.kind],
        },
        title: `${flavorNodeName(n.data.path)}（${KIND_JA[c.kind]}）\n関連の強さ：産地 ${c.origin}% ／ 焙煎度 ${c.roast}%${dominantNote}`,
      });
    }
    return items;
  }, [data, resolvedAttributes]);
  const ringOnlyRadius = Math.max(0, radius - RING_MAX - RING_GAP);
  let ringLabelFontSize =
    radius >= RING_LABEL_MIN_RADIUS
      ? Math.max(8, Math.min(11, radius / 30))
      : 0;
  let wheelRadius = ringOnlyRadius;
  if (ringLabelFontSize > 0) {
    const fitted = fitWheelRadius(
      viewport.width,
      viewport.height,
      ringItems
        .filter((item) => item.label)
        .map((item) => ({
          angle: (item.x0 + item.x1) / 2,
          offset: RING_GAP + item.thickness + RING_LABEL_GAP,
          length: Math.max(
            ...item.label.lines.map((line) =>
              textWidth(line, ringLabelFontSize, viewportRef.current),
            ),
          ),
          halfHeight: ringLabelFontSize * 0.6 * item.label.lines.length,
        })),
      RING_LABEL_EDGE,
    );
    // Too cramped for labels to leave a readable wheel: drop them instead.
    if (fitted < ringOnlyRadius * 0.6) ringLabelFontSize = 0;
    else wheelRadius = Math.min(ringOnlyRadius, fitted);
  }
  const { root, shape, ring, ringLabels } = useMemo(() => {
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
    const ring = [];
    const ringLabels = [];
    for (const item of ringItems) {
      const outer = wheelRadius + RING_GAP + item.thickness;
      const part = (key, x0, x1, fill) => ({
        key: `${item.id}-${key}`,
        id: item.id,
        d: ringArc.outerRadius(outer)({ startAngle: x0, endAngle: x1 }),
        fill,
        title: item.title,
      });
      if (item.weak) {
        ring.push(part("weak", item.x0, item.x1, RING_COLORS.weak));
      } else {
        ring.push(
          part("origin", item.x0, item.mid, RING_COLORS.origin),
          part("roast", item.mid, item.x1, RING_COLORS.roast),
        );
      }
      if (item.label && ringLabelFontSize > 0) {
        const angle = (((item.x0 + item.x1) / 2) * 180) / Math.PI;
        const leftSide = angle >= 180;
        const labelRadius = outer + RING_LABEL_GAP;
        ringLabels.push({
          id: item.id,
          lines: item.label.lines,
          fill: item.label.fill,
          textAnchor: leftSide ? "end" : "start",
          transform: `rotate(${angle - 90}) translate(${labelRadius},0)${leftSide ? " rotate(180)" : ""}`,
          title: item.title,
        });
      }
    }
    return { root, shape, ring, ringLabels };
  }, [data.root, ringItems, wheelRadius, ringLabelFontSize]);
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
      <div
        className="flavor-wheel-scroll"
        ref={scrollRef}
        style={{ "--wheel-zoom": zoom }}
      >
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
                  const label = sunburstLabel(
                    n,
                    sunburstLabelLines(n.data.path),
                  );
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
              {ringLabels.length > 0 && (
                <g className="flavor-character-ring-labels">
                  {ringLabels.map((l) => (
                    // biome-ignore lint/a11y/noStaticElementInteractions: mirrors the segment it belongs to
                    <text
                      key={l.id}
                      transform={l.transform}
                      textAnchor={l.textAnchor}
                      dominantBaseline="middle"
                      fill={l.fill}
                      fontSize={ringLabelFontSize}
                      opacity={!hoveredId || hoveredId === l.id ? 1 : 0.45}
                      onMouseEnter={() => setHoveredId(l.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => onSelect(l.id)}
                    >
                      {l.lines.map((line, i) => (
                        <tspan
                          key={line}
                          x="0"
                          dy={
                            i === 0
                              ? `${-0.6 * (l.lines.length - 1)}em`
                              : "1.2em"
                          }
                        >
                          {line}
                        </tspan>
                      ))}
                      <title>{l.title}</title>
                    </text>
                  ))}
                </g>
              )}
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
      </div>
      <div className="flavor-ring-key" aria-hidden="true">
        <span>外周の帯：</span>
        <span>
          <i style={{ background: RING_COLORS.origin }} />
          産地
        </span>
        <span>
          <i style={{ background: RING_COLORS.roast }} />
          焙煎度
        </span>
        <span>
          <i style={{ background: RING_COLORS.weak }} />
          どちらとも関連が弱い
        </span>
        <span className="flavor-ring-row">
          外周の文字＝一番見つかりやすい産地／焙煎度
        </span>
        <span className="flavor-ring-row flavor-ring-scale">
          太さ＝関連の強さ（産地＋焙煎度）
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
