"use client";

import { runUrl } from "../../lib/client";
import ReceiptExplorer from "./receipt-explorer";

export default function Explorer() {
  return <ReceiptExplorer runUrl={runUrl} />;
}
