import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import FlavorDetail from "./components/FlavorDetail";
import FlavorMatrix, {
  describeCellShort,
  MatrixLegend,
  useFlavorMatrix,
} from "./components/FlavorMatrix";
import OriginDetail from "./components/OriginDetail";
import SunburstFlavorChart, {
  RING_LABEL_COLORS,
} from "./components/SunburstFlavorChart";
import { useFlavorData } from "./hooks/useFlavorData";
import { CUP_NOTE, MIN_ORIGIN_BEANS } from "./lib/flavorStats";
import "./flavor-explorer.css";

export const datasetLabel = (version) => {
  const [y, m] = String(version ?? "").split(".");
  return m ? `${y}年${Number(m)}月` : "";
};

export function FlavorCredits({ version, products, rows, summary }) {
  return (
    <footer className="flavor-footer">
      {summary && <p>{summary}</p>}
      <p>
        Data: RoasterDB (DataEngineered)
        {datasetLabel(version) ? `, ${datasetLabel(version)}取得` : ""}
        {products
          ? `（${products.toLocaleString()} 商品 / ${rows.toLocaleString()} 行）`
          : ""}{" "}
        ／ Flavor taxonomy: SCA Coffee Taster's Flavor Wheel
      </p>
      <p>
        値は、店の説明文に書かれた味の傾向です。各焙煎所とは関係のない非公式の可視化です。
      </p>
    </footer>
  );
}

function LoadError({ error }) {
  return (
    <div role="alert" className="flavor-card">
      <h2>データを読み込めませんでした</h2>
      <p>{error}</p>
      <p>
        src/data/flavor_beans.json がない場合は、data/private
        に有料データを配置して npm run export:flavor-data を実行してください。
      </p>
    </div>
  );
}

// The table sits in the middle until an origin is chosen, then slides left as
// the origin's detail comes in (and back when it closes). The SVG's own
// alignment changes at once, so the move is played back from where it was.
function useTableSlide(open) {
  const ref = useRef(null);
  const before = useRef(null);
  const svg = useCallback(
    () => ref.current?.querySelector("svg.flavor-matrix"),
    [],
  );
  const measure = useCallback(() => {
    const el = svg();
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    el.style.transition = "";
    el.style.transform = "";
    before.current = el.getScreenCTM();
  }, [svg]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the side column appears or goes
  useLayoutEffect(() => {
    const el = svg();
    const from = before.current;
    before.current = null;
    if (!el || !from) return;
    const to = el.getScreenCTM();
    if (!to?.a) return;
    const box = el.getBoundingClientRect();
    el.style.transformOrigin = `${to.e - box.left}px ${to.f - box.top}px`;
    el.style.transform = `translate(${from.e - to.e}px, ${from.f - to.f}px) scale(${from.a / to.a})`;
    el.getBoundingClientRect();
    el.style.transition = "transform .7s cubic-bezier(.2,.8,.2,1)";
    el.style.transform = "";
  }, [open]);
  return { ref, measure };
}

function MatrixSection({
  data,
  attributes,
  onSelect,
  initialOrigin = null,
  initialFlavorId = null,
}) {
  const [level, setLevel] = useState("mid");
  const { matrix, orders, notes } = useFlavorMatrix(data, attributes, level);
  const [cell, setCell] = useState(null);
  // The chosen origin (column index) and, when a cell was pressed, its flavor
  // row. Origins stay the same across levels; flavor rows do not.
  const [origin, setOrigin] = useState(() => {
    if (!initialOrigin) return null;
    const idx = matrix.origins.indexOf(initialOrigin);
    return idx >= 0 ? idx : null;
  });
  const [focus, setFocus] = useState(() => {
    if (!initialOrigin || !initialFlavorId) return null;
    if (matrix.origins.indexOf(initialOrigin) < 0) return null;
    const idx = matrix.rows.findIndex((r) => r.id === initialFlavorId);
    return idx >= 0 ? idx : null;
  });
  const open = origin != null;
  const slide = useTableSlide(open);
  const choose = (j, i = null) => {
    if (!open) slide.measure();
    setOrigin(j);
    setFocus(i);
  };
  const closeOrigin = () => {
    slide.measure();
    setOrigin(null);
    setFocus(null);
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      slide.measure();
      setOrigin(null);
      setFocus(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, slide.measure]);
  // On phones the origin's detail opens below the table: bring it into view.
  const sideRef = useRef(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when another origin or cell is chosen
  useEffect(() => {
    if (open && window.matchMedia("(max-width: 640px)").matches)
      sideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [open, origin, focus]);
  // Order and colors are fixed to the proposed ones here; the plain variants
  // for the evaluation live at #matrix-plain.
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape closes the origin from the keyboard
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the origin from the keyboard
    <section
      className={`flavor-card flavor-matrix-card${open ? " has-origin" : ""}`}
      onClick={(e) => {
        // Clicking anywhere but a cell, label, control or the origin panel
        // closes the origin.
        if (
          open &&
          !e.target.closest("rect, text, button, a, .flavor-matrix-side")
        )
          closeOrigin();
      }}
    >
      <div className="flavor-section-heading flavor-network-heading">
        <div>
          {/* The tab above already names the table. */}
          <h2>味 × 産地の早見表</h2>
          <p>産地を押すと傾向、味を押すと詳細が出ます。</p>
          {/* Empty until a cell is hovered: no hint sentence. */}
          <p className="flavor-matrix-readout" aria-live="polite">
            {cell && describeCellShort(matrix, cell[0], cell[1])}
          </p>
        </div>
        {/* The legend stays in the heading, so it is there while an origin is open. */}
        <div className="flavor-matrix-tools">
          <div className="flavor-matrix-key">
            <MatrixLegend color="vsup" />
          </div>
          {/* Both choices stay visible, so the current one is never in doubt. */}
          {/* A div, not a fieldset: Chrome adds height below a fieldset's content. */}
          <div
            className="flavor-segmented"
            role="group"
            aria-label="味の細かさ"
          >
            {[
              ["mid", "まとめて"],
              ["leaf", "細かく"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={level === key}
                onClick={() => {
                  setLevel(key);
                  setFocus(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flavor-matrix-body">
        <div
          className={`flavor-matrix-scroll${open ? "" : " is-centered"}`}
          ref={slide.ref}
        >
          <FlavorMatrix
            matrix={matrix}
            orders={orders}
            notes={notes}
            level={level}
            order="similar"
            color="vsup"
            transpose
            align={open ? "start" : "center"}
            onSelectRow={onSelect}
            onHover={setCell}
            selectedOrigin={origin}
            focus={focus == null ? null : [focus, origin]}
            onSelectOrigin={(j) => choose(j)}
            onSelectCell={(i, j) => choose(j, i)}
          />
        </div>
        {open && (
          <div className="flavor-matrix-side" ref={sideRef}>
            <OriginDetail
              matrix={matrix}
              origin={origin}
              focus={focus}
              onSelectFlavor={onSelect}
              onClose={closeOrigin}
            />
          </div>
        )}
      </div>
    </section>
  );
}

export default function FlavorExplorerPage() {
  const { data, attributes, error } = useFlavorData();
  // Nothing is selected at first: the sunburst sits alone in the middle, and
  // the detail slides in from the right once a flavor is chosen.
  const [selectedId, setSelectedId] = useState(null);
  // The page never scrolls on wide screens: the wheel and the table take turns.
  const [view, setView] = useState("wheel");
  // When jumping from a flavor's origin chart to the matrix, open that origin.
  const [matrixTarget, setMatrixTarget] = useState(null);
  const node = data && selectedId ? data.nodes.get(selectedId) : null;
  // Keep showing the last flavor while the panel slides out.
  const lastNode = useRef(null);
  if (node) lastNode.current = node;
  const detailRef = useRef(null);
  const open = Boolean(node);
  const close = () => setSelectedId(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setSelectedId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  // Bring the top of the detail into view: on narrow screens it sits below the
  // sunburst, and on wide ones the large wheel may have been scrolled past it.
  useEffect(() => {
    const el = detailRef.current;
    if (!selectedId || !el) return;
    const narrow = window.matchMedia("(max-width: 1023px)").matches;
    if (narrow || el.getBoundingClientRect().top < 0)
      el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selectedId]);
  // One flavor at a time: choosing the selected flavor again keeps it.
  const select = (id) => {
    if (data?.nodes.get(id)?.path.length) setSelectedId(id);
  };
  // On the sunburst, choosing the open flavor again closes the detail and
  // brings the wheel back to the middle.
  const toggle = (id) => (id === selectedId ? close() : select(id));
  // From the table: go back to the wheel with the flavor's detail open.
  const selectAndShow = (id) => {
    select(id);
    setView("wheel");
    window.scrollTo({ top: 0 });
  };
  // From a flavor's origin chart: open the table with that origin's detail.
  const selectOriginAndShow = (originName) => {
    setMatrixTarget({ origin: originName, flavorId: selectedId });
    setView("matrix");
    window.scrollTo({ top: 0 });
  };
  return (
    <main className="flavor-explorer">
      {/* No page header: the page starts at 「味を選ぶ」. The title stays for
          screen readers. */}
      <h1 className="flavor-visually-hidden">味から選ぶ産地と焙煎</h1>
      {error ? (
        <LoadError error={error} />
      ) : !data ? (
        <p role="status">データを読み込んで味の階層を構築しています…</p>
      ) : (
        <>
          {/* The data source and notes sit behind the "?" button so the figures
              get the full height. */}
          <div className="flavor-topbar">
            <div className="flavor-topbar-start">
              <img
                className="flavor-brand"
                src="/images/logo/logo.svg"
                width="466"
                height="120"
                alt="pickcup"
              />
              <div className="flavor-tabs" role="tablist" aria-label="表示">
                {[
                  ["wheel", "味を選ぶ"],
                  ["matrix", "味 × 産地の早見表"],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={view === key}
                    onClick={() => {
                      if (key === "matrix" && view !== "matrix")
                        setMatrixTarget(null);
                      setView(key);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="flavor-about-btn"
              popoverTarget="flavor-about"
              aria-label="見方とデータ"
              title="見方とデータ"
            >
              ?
            </button>
            <div id="flavor-about" className="flavor-about" popover="auto">
              {/* Shown only on request: the study measures whether the page is
                  understood without being told. */}
              <section className="flavor-howto">
                <h2>このページの見方</h2>
                <ol>
                  <li>
                    円の中から気になる味を選ぶと、その味に出会いやすい産地や焙煎度が表示されます。
                  </li>
                  <li>
                    外周の帯の色は、産地（緑）と焙煎度（茶）のどちらと関連が強いかを示しています。
                  </li>
                  <li>
                    「味 ×
                    産地の早見表」では、産地ごとに多く見られる味を確認できます。
                  </li>
                </ol>
                <p>{CUP_NOTE}</p>
              </section>
              <FlavorCredits
                version={data.datasetVersion}
                products={data.totalProducts}
                rows={data.totalRows}
                summary={`味タグの付いた豆 ${data.beans.length.toLocaleString()}件・${attributes.origins.length}産地（${MIN_ORIGIN_BEANS}件以上の産地だけを表示）`}
              />
            </div>
          </div>
          <div
            className={`flavor-main${open ? " is-open" : ""}`}
            hidden={view !== "wheel"}
          >
            {/* biome-ignore lint/a11y/noStaticElementInteractions: Escape closes the detail from the keyboard */}
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the detail from the keyboard */}
            <section
              className="flavor-card flavor-sunburst-card"
              onClick={(e) => {
                // Clicking anywhere but a flavor, ring or button closes the detail.
                if (open && !e.target.closest("path, text, button, a")) close();
              }}
            >
              <div className="flavor-section-heading flavor-network-heading">
                <div>
                  <h2>味を選ぶ</h2>
                  <p>
                    円の内側から外側に向かって、味が細かく分類されています。
                  </p>
                  <p>
                    外周の帯の色は、それぞれの味と
                    <span style={{ color: RING_LABEL_COLORS.origin }}>
                      産地（緑）
                    </span>
                    ・
                    <span style={{ color: RING_LABEL_COLORS.roast }}>
                      焙煎度（茶）
                    </span>
                    との関連の強さを表しています。
                  </p>
                </div>
              </div>
              <SunburstFlavorChart
                data={data}
                attributes={attributes}
                selectedIds={selectedId ? [selectedId] : []}
                onSelect={toggle}
              />
            </section>
            <section
              ref={detailRef}
              className="flavor-card flavor-detail-card"
              aria-live="polite"
              aria-hidden={!open}
              inert={!open}
            >
              <div className="flavor-section-heading flavor-detail-top">
                <span>選んだ味</span>
                <button
                  type="button"
                  className="flavor-detail-close"
                  onClick={close}
                  aria-label="詳細を閉じる"
                >
                  ×
                </button>
              </div>
              {lastNode.current && (
                <FlavorDetail
                  data={data}
                  attributes={attributes}
                  node={lastNode.current}
                  onSelectOrigin={selectOriginAndShow}
                />
              )}
            </section>
          </div>
          {view === "matrix" && (
            <MatrixSection
              data={data}
              attributes={attributes}
              onSelect={selectAndShow}
              initialOrigin={matrixTarget?.origin ?? null}
              initialFlavorId={matrixTarget?.flavorId ?? null}
            />
          )}
        </>
      )}
    </main>
  );
}

export { LoadError };
