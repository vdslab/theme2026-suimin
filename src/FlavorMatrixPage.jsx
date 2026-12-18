import { useState } from "react";
import FlavorMatrix, {
  describeCell,
  MatrixLegend,
  useFlavorMatrix,
} from "./components/FlavorMatrix";
import { FlavorCredits, LoadError } from "./FlavorExplorerPage";
import { useFlavorData } from "./hooks/useFlavorData";
import "./flavor-explorer.css";

// Pages for the evaluation: the same data at the same cell size, either as
// the proposed map (#matrix: reordered, uncertainty palette) or a plain
// heatmap (#matrix-plain: wheel order, ordinary palette). No toggles, so
// participants cannot switch views.
export default function FlavorMatrixPage({ variant }) {
  const { data, attributes, error } = useFlavorData();
  const proposed = variant === "proposed";
  return (
    <main className="flavor-explorer flavor-matrix-page">
      {error ? (
        <LoadError error={error} />
      ) : !data ? (
        <p role="status">データを読み込んでいます…</p>
      ) : (
        <MatrixOnly data={data} attributes={attributes} proposed={proposed} />
      )}
    </main>
  );
}

function MatrixOnly({ data, attributes, proposed }) {
  // No group names: they spell out which origins go together.
  const { matrix, orders } = useFlavorMatrix(data, attributes, "mid");
  const [cell, setCell] = useState(null);
  const color = proposed ? "vsup" : "plain";
  return (
    <>
      <section className="flavor-card flavor-matrix-card flavor-matrix-eval">
        <div className="flavor-matrix-eval-head">
          <div>
            <h1>味と産地の早見表</h1>
            <p>
              横の行が産地、縦の列が味です。赤が濃いほど、その産地の豆に、その味が平均より多く書かれています（青は少ない）。
              {proposed
                ? "件数が少なく確かでないマスほど、色が灰色に近づきます。"
                : ""}
            </p>
          </div>
          <MatrixLegend color={color} />
        </div>
        <p className="flavor-matrix-readout" aria-live="polite">
          {cell
            ? describeCell(matrix, cell[0], cell[1])
            : "マスにカーソルを合わせると、件数と10杯中何杯かが出ます。"}
        </p>
        <div className="flavor-matrix-scroll">
          <FlavorMatrix
            matrix={matrix}
            orders={orders}
            level="mid"
            order={proposed ? "similar" : "wheel"}
            color={color}
            transpose
            onHover={setCell}
          />
        </div>
      </section>
      <FlavorCredits version={data.datasetVersion} />
    </>
  );
}
