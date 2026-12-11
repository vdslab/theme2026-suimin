import { useEffect, useState } from "react";
import FlavorExplorerPage from "./FlavorExplorerPage";
import FlavorMatrixPage from "./FlavorMatrixPage";

// The flavor explorer is the top page. #matrix / #matrix-plain: the matrix
// alone, proposed and plain, for the evaluation. #sunburst still opens the
// explorer for old links.
const route = () => window.location.hash;

function App() {
  const [hash, setHash] = useState(route);
  useEffect(() => {
    const update = () => setHash(route());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  if (hash === "#matrix") return <FlavorMatrixPage variant="proposed" />;
  if (hash === "#matrix-plain") return <FlavorMatrixPage variant="plain" />;
  return <FlavorExplorerPage />;
}

export default App;
