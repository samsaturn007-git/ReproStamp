import { createRoot } from "react-dom/client";
import ReceiptExplorer from "../app/explore/receipt-explorer";
import "../app/style.css";

createRoot(document.getElementById("root")!).render(<ReceiptExplorer />);
