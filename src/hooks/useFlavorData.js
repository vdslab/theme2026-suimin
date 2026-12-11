import { useEffect, useState } from "react";
import { buildFlavorIndex } from "../lib/flavorData";
import { beanAttributes } from "../lib/flavorStats";

// Loads the public flavor data and builds the flavor hierarchy and per-bean
// attributes.
export function useFlavorData() {
  const [state, setState] = useState({ data: null, attributes: null });
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    import("../data/flavor_beans.json")
      .then(({ default: published }) => {
        const data = buildFlavorIndex(published);
        if (!data.initialId) throw new Error("有効な味タグが見つかりません。");
        data.datasetVersion = published.datasetVersion;
        if (active) setState({ data, attributes: beanAttributes(data.beans) });
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  return { ...state, error };
}
