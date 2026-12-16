import { ExternalLink, Monitor, PanelsTopLeft, FileCheck2 } from "lucide-react";
import type { ReactNode } from "react";

export function Navigation({
  explorer = false,
  demo = false,
  children,
}: {
  explorer?: boolean;
  demo?: boolean;
  children?: ReactNode;
}) {
  const home = demo ? "./" : "/explore";
  return (
    <header className="nav">
      <div>
        <a className="brand" href={home}>
          <img src={demo ? "./reprostamp.svg" : "/reprostamp.svg"} alt="" width="38" height="38" />
          ReproStamp
        </a>
        <nav>
          <a href={home} aria-current={explorer ? "page" : undefined}>
            <FileCheck2 />
            Receipt explorer
          </a>
          {demo ? (
            <a href="https://github.com/samsaturn007-git/ReproStamp">
              <ExternalLink />
              View on GitHub
            </a>
          ) : (
            <a href="/" aria-current={!explorer ? "page" : undefined}>
              <PanelsTopLeft />
              Run dashboard
            </a>
          )}
        </nav>
        <div className="local">
          <Monitor />
          {demo ? "ZIPs open in your browser" : "Local workspace"}
        </div>
        {children}
      </div>
    </header>
  );
}
