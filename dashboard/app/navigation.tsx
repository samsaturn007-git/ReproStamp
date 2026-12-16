import { Monitor, PanelsTopLeft, FileCheck2 } from "lucide-react";
import type { ReactNode } from "react";

export function Navigation({ explorer = false, children }: { explorer?: boolean; children?: ReactNode }) {
  return (
    <header className="nav">
      <div>
        <a className="brand" href="/explore">
          <img src="/reprostamp.svg" alt="" width="38" height="38" />
          ReproStamp
        </a>
        <nav>
          <a href="/explore" aria-current={explorer ? "page" : undefined}>
            <FileCheck2 />
            Receipt explorer
          </a>
          <a href="/" aria-current={!explorer ? "page" : undefined}>
            <PanelsTopLeft />
            Run dashboard
          </a>
        </nav>
        <div className="local">
          <Monitor />
          Local workspace
        </div>
        {children}
      </div>
    </header>
  );
}
