import { useEffect, useRef, useState } from "react";
import FlavorDetail from "./components/FlavorDetail";
import FlavorMatrix, {
  describeCell,
  MatrixLegend,
  useFlavorMatrix,
} from "./components/FlavorMatrix";
import OriginDetail from "./components/OriginDetail";
import SunburstFlavorChart from "./components/SunburstFlavorChart";
import { useFlavorData } from "./hooks/useFlavorData";
import { translateCountry } from "./lib/countryNames";
import { flavorNodeName } from "./lib/flavorJapanese";
import { matrixHighlights } from "./lib/flavorMatrix";
import { formatBags, MIN_ORIGIN_BEANS } from "./lib/flavorStats";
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

function Toggle({ pressed, onClick, children }) {
  return (
    <button
      type="button"
      className="flavor-view-toggle-btn"
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function MatrixHighlights({ matrix }) {
  const items = matrixHighlights(matrix);
  if (!items.length) return null;
  return (
    <ul className="flavor-matrix-highlights">
      {items.map((c) => (
        <li key={`${c.i}-${c.j}`}>
          <b>{translateCountry(matrix.origins[c.j])}</b>の豆は、
          <b>{flavorNodeName(matrix.rows[c.i].path)}</b>
          の味が書かれた豆が平均の{c.ratio.toFixed(1)}倍（10袋中
          {formatBags(c.p)}袋）
        </li>
      ))}
    </ul>
  );
}

function MatrixSection({ data, attributes, selectedId, onSelect }) {
  const [level, setLevel] = useState("mid");
  const { matrix, orders, notes } = useFlavorMatrix(data, attributes, level);
  const [cell, setCell] = useState(null);
  // The chosen origin (column index) and, when a cell was pressed, its flavor
  // row. Origins stay the same across levels; flavor rows do not.
  const [origin, setOrigin] = useState(null);
  const [focus, setFocus] = useState(null);
  const closeOrigin = () => {
    setOrigin(null);
    setFocus(null);
  };
  useEffect(() => {
    if (origin == null) return;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setOrigin(null);
      setFocus(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [origin]);
  // Order and colors are fixed to the proposed ones here; the plain variants
  // for the evaluation live at #matrix-plain.
  // Origins down and flavors across. The detailed flavors make a wide table,
  // so on taller screens the notes sit below it instead of beside it.
  const wide = level === "leaf";
  return (
    <section
      className={`flavor-card flavor-matrix-card${wide ? " is-wide" : ""}${origin != null ? " has-origin" : ""}`}
    >
      <div className="flavor-section-heading flavor-network-heading">
        <div>
          {/* The tab above already names the table. */}
          <h2>どの産地でどの味に出会えるか</h2>
          <p>
            赤が濃いほど、その産地の豆にその味が多く書かれています（青は少ない）。産地の名前やマスを押すと、その産地の味の傾向が出ます。味の名前を押すと、「味を選ぶ」でその味の詳細が開きます。
          </p>
        </div>
        <div className="flavor-toggle-row">
          <Toggle
            pressed={level === "mid"}
            onClick={() => {
              setLevel((v) => (v === "mid" ? "leaf" : "mid"));
              setFocus(null);
            }}
          >
            {level === "mid" ? "味をまとめて表示" : "味を細かく表示"}
          </Toggle>
        </div>
      </div>
      <div className="flavor-matrix-body">
        <div className="flavor-matrix-scroll">
          <FlavorMatrix
            matrix={matrix}
            orders={orders}
            notes={notes}
            level={level}
            order="similar"
            color="vsup"
            transpose
            selectedId={selectedId}
            onSelectRow={onSelect}
            onHover={setCell}
            selectedOrigin={origin}
            focus={focus == null ? null : [focus, origin]}
            onSelectOrigin={(j) => {
              setOrigin(j);
              setFocus(null);
            }}
            onSelectCell={(i, j) => {
              setOrigin(j);
              setFocus(i);
            }}
          />
        </div>
        <div className="flavor-matrix-side">
          <p className="flavor-matrix-readout" aria-live="polite">
            {cell
              ? describeCell(matrix, cell[0], cell[1])
              : "マスにカーソルを合わせると、件数と10袋中何袋かが出ます。"}
          </p>
          {origin != null ? (
            <OriginDetail
              matrix={matrix}
              origin={origin}
              focus={focus}
              onSelectFlavor={onSelect}
              onClose={closeOrigin}
            />
          ) : (
            <>
              <MatrixHighlights matrix={matrix} />
              <div className="flavor-matrix-key">
                <MatrixLegend color="vsup" />
                <details className="flavor-detail-more">
                  <summary>この表の読み方</summary>
                  <p className="flavor-note">
                    件数が少なく確かでないマスは、薄い色や灰色にまとめています（割合の95%区間の幅で4段階、VSUP）。行と列は、出方の似ているものが隣に来るように並べています（階層クラスタリング＋最適葉順序）。すき間はまとまりの区切りで、右と下にそのまとまりの特徴を書いています。焙煎度は豆の一部でしか分からないため、列には入れていません。
                  </p>
                </details>
              </div>
            </>
          )}
        </div>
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
              {/* Wordmark only for now; the logo mark is still being decided. */}
              <span className="flavor-brand">pickcup</span>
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
                    onClick={() => setView(key)}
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
              aria-label="データと注意書き"
              title="データと注意書き"
            >
              ?
            </button>
            <div id="flavor-about" className="flavor-about" popover="auto">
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
            <section className="flavor-card flavor-sunburst-card">
              <div className="flavor-section-heading flavor-network-heading">
                <div>
                  <h2>味を選ぶ</h2>
                  <p>
                    内側から大分類 → 中分類 →
                    細かい味。大まかな味だけを選んでもかまいません。外周の帯は、その味が産地で決まるか（緑）焙煎で決まるか（茶）を表します。
                  </p>
                </div>
              </div>
              <SunburstFlavorChart
                data={data}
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
                />
              )}
            </section>
          </div>
          {view === "matrix" && (
            <MatrixSection
              data={data}
              attributes={attributes}
              selectedId={selectedId}
              onSelect={selectAndShow}
            />
          )}
        </>
      )}
    </main>
  );
}

export { LoadError };
