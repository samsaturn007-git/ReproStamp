"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  BadgeCheck,
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  Cpu,
  Download,
  FileArchive,
  GitCommitHorizontal,
  Grid2X2,
  ShieldCheck,
  Upload,
  X,
  Clock3,
  Layers,
} from "lucide-react";
import {
  artifact,
  browsers,
  compare,
  differences,
  openBundle,
  repeats,
  sides,
  type Bundle,
} from "../../lib/explorer";
import { Navigation } from "../navigation";

const samples = [
  [
    "checkout-receipt.zip",
    "Checkout fix · ARM64",
    "e18f6d5d668ca9a392b66500a9cb32f4d22493e20f2d7a4a7964c38dfd089bf5",
  ],
  [
    "checkout-ineffective.zip",
    "Ineffective patch · ARM64",
    "e9cc10423bb38ca11ea5e759c1efce949562ef3184262ff8e29b556ce369fdf5",
  ],
  [
    "checkout-amd64.zip",
    "Checkout fix · AMD64",
    "f02d1019b4128d56b1f1a3c3ab263d08e3fd38511b43999a378408cbc14f5994",
  ],
];

async function load(url: string, label: string, source: "run" | "sample") {
  const response = await fetch(url);
  if (!response.ok) throw Error();
  return openBundle(await response.blob(), label, source);
}

export default function ReceiptExplorer({ runUrl }: { runUrl?: (id: string) => string }) {
  const [items, setItems] = useState<Bundle[]>([]);
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    const run = runUrl ? new URLSearchParams(location.search).get("run") : null;
    const requests: Promise<Bundle>[] = samples.map(async ([file, label, digest]) => {
      // Checkout totals and promo text apply only to these reviewed payloads.
      const bundle = await load((runUrl ? "/explore/" : "./explore/") + file, label, "sample");
      if (bundle.digest !== digest) throw Error();
      return bundle;
    });
    if (runUrl && run !== null)
      requests.unshift(
        /^[a-f0-9-]{36}$/.test(run)
          ? load(runUrl(run) + "/receipt", "Run " + run.slice(0, 8), "run")
          : Promise.reject(Error()),
      );
    Promise.allSettled(requests).then((results) => {
      if (!live) return;
      const loaded = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      setItems(loaded);
      if (run !== null && results[0].status === "rejected") setSelected(-1);
      if (loaded.length !== requests.length)
        setError("Some receipts could not be opened. Check access, expiry and file integrity.");
      setBusy(false);
    });
    return () => {
      live = false;
    };
  }, [runUrl]);

  async function add(file: File) {
    setBusy(true);
    setError("");
    try {
      const bundle = await openBundle(file, file.name);
      const existing = items.findIndex((b) => b.digest === bundle.digest);
      if (existing < 0)
        setItems([...items, { ...bundle, name: file.name + " · " + bundle.digest.slice(0, 8) }]);
      setSelected(existing < 0 ? items.length : existing);
    } catch {
      setError(
        "Cannot open this receipt. Choose a comparison ZIP up to 32 MiB with intact hashes. Check it with reprostamp verify.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Navigation explorer demo={!runUrl} />
      <main className="explorer">
        <div className="tools">
          <div className="picker">
            <FileArchive />
            <select
              aria-label="Active receipt"
              disabled={busy}
              value={selected}
              onChange={(e) => {
                setSelected(Number(e.target.value));
                setError("");
              }}
            >
              {selected < 0 && <option value="-1">Choose a receipt</option>}
              {!items.length && <option>{busy ? "Opening receipts…" : "No receipts"}</option>}
              {items.map((b, i) => (
                <option key={i} value={i}>
                  {b.source === "sample" ? "Sample · " : ""}
                  {b.name}
                </option>
              ))}
            </select>
            <ChevronDown />
          </div>
          {items[selected]?.source === "file" && (
            <button
              type="button"
              className="quiet compact close-file"
              disabled={busy}
              aria-label="Close local ZIP"
              title="Close local ZIP"
              onClick={() => {
                setItems(items.filter((_, i) => i !== selected));
                setSelected(Math.max(0, selected - 1));
                setError("");
              }}
            >
              <X /> <span>Close ZIP</span>
            </button>
          )}
          <input
            type="file"
            hidden
            ref={input}
            accept=".zip"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) add(file);
              e.target.value = "";
            }}
          />
          <button className="primary" disabled={busy} onClick={() => input.current?.click()}>
            <Upload />
            Open ZIP
          </button>
        </div>
        {error && (
          <p role="alert" className="alert">
            {error}
          </p>
        )}
        {items[selected] && <Report key={items[selected].digest} items={items} selected={selected} />}
      </main>
    </>
  );
}

type Row = ReturnType<typeof compare>[number];
const tabs = [
  ["Browser matrix", Grid2X2],
  ["Compare receipts", ArrowRightLeft],
  ["Environment", Cpu],
] as const;
const short = (hash: string | null) => hash?.slice(0, 8) ?? "Unknown";
const pretty = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase().replaceAll("_", " ");

function Report({ items, selected }: { items: Bundle[]; selected: number }) {
  const current = items[selected];
  const { data: p } = current;
  const [other, setOther] = useState(() => {
    if (current.source === "sample")
      return items.findIndex((b, i) => i !== selected && b.source === "sample");
    return items.findLastIndex((b, i) => i !== selected && b.source !== "sample");
  });
  const [tab, setTab] = useState(0);
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState("");
  const comparing = tab === 1 && Boolean(items[other]);
  const reference = comparing ? items[other] : current;
  const left = reference.data;
  const rows = useMemo(() => compare(left, p, comparing), [left, p, comparing]);
  const drift = comparing ? differences(left, p) : [];
  const count = rows.reduce((n, r) => n + r.changes, 0);
  const passed = p.attempts
    .filter((a) => a.side === "head")
    .flatMap((a) => a.cases)
    .filter((c) => c.status === "passed").length;
  const verified = p.verdict === "VERIFIED";
  const first = comparing ? left.head_sha : p.base_sha;
  const title = current.source === "sample" ? "Discount checkout" : current.name;
  const search = query.trim().toLowerCase();
  const visible = rows.filter((r) => {
    const match = (r.id + " " + browsers[r.engine]).toLowerCase().includes(search);
    if (!match) return false;
    if (filter === "Changes") return r.changes > 0;
    if (filter === "Needs review") return r.after.some((c) => c?.status !== "passed");
    return true;
  });
  const groups = new Map<string, Row[]>();
  for (const row of visible) {
    const group = groups.get(row.id);
    if (group) group.push(row);
    else groups.set(row.id, [row]);
  }
  const description =
    current.source === "sample"
      ? verified
        ? "All three browsers reproduced the bug. With SAVE10, the total fell from $110.00 to the expected $90.00. Without a code it stayed at $100.00."
        : "The patch still charged $110.00 with SAVE10. All three browsers expected $90.00. The full price stayed at $100.00."
      : p.detail;
  const total = p.plan.case_ids.length * p.plan.engines.length * 2;
  const verdict = pretty(p.verdict);
  const summary = [
    `ReproStamp · ${p.verdict} · execution ${p.execution_state}`,
    `Base ${p.base_sha ?? "unknown"} → candidate ${p.head_sha ?? "unknown"}`,
    description,
    `${passed}/${total} candidate functional checks passed.`,
    comparing
      ? `Compared with candidate ${first ?? "unknown"} (${left.verdict}). Reference payload SHA-256 ${reference.digest}`
      : "",
    drift.length ? "Comparison warning — " + drift.join(", ") : "",
    `${count} changed outcomes or assertions`,
    ...rows
      .filter((r) => r.changes)
      .map(
        (r) =>
          `- ${browsers[r.engine]} / ${r.id} — ${r.before.map((c) => c?.status ?? "missing").join(", ")} → ${r.after.map((c) => c?.status ?? "missing").join(", ")}`,
      ),
    `Payload SHA-256 ${current.digest}`,
  ]
    .filter(Boolean)
    .join("\n");
  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied("Copied");
    } catch {
      setCopied("Clipboard unavailable");
    }
    setTimeout(() => setCopied(""), 2200);
  }
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(current.zip);
    link.download = "receipt-" + short(p.head_sha) + ".zip";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <span className="eyebrow">Verification receipt</span>
          <div className="headline">
            <h1>{title}</h1>
            <span className={`seal badge-${p.verdict.toLowerCase()}`}>
              {verified ? <BadgeCheck /> : <CircleAlert />}
              {verdict}
            </span>
          </div>
          <div className="refs">
            <GitCommitHorizontal />
            Base <code title={p.base_sha ?? undefined}>{short(p.base_sha)}</code>
            <ArrowRight />
            Candidate <code title={p.head_sha ?? undefined}>{short(p.head_sha)}</code>
          </div>
          <p>{description}</p>
        </div>
        {current.source === "sample" && (
          <div className="ticket">
            <div>
              <b>Checkout</b>
              <span>SAVE10</span>
            </div>
            <div>
              Baseline <strong>$110.00</strong>
            </div>
            <div>
              Candidate{" "}
              <strong className={verified ? "correct" : "incorrect"}>
                {verified ? "$90.00" : "$110.00"}
              </strong>
            </div>
            <div>
              Expected <strong>$90.00</strong>
            </div>
          </div>
        )}
      </section>
      <div className="report-nav">
        <div>
          {tabs.map(([name, Icon], i) => (
            <button
              key={name}
              aria-pressed={tab === i}
              onClick={() => {
                setTab(i);
                setFilter(i === 1 ? "Changes" : "All");
                setQuery("");
                setCopied("");
              }}
            >
              <Icon />
              {name}
            </button>
          ))}
        </div>
        <div>
          <button className="outline" onClick={copy}>
            <Copy />
            {copied || "Copy summary"}
          </button>
          <button
            className="outline"
            onClick={download}
            aria-label="Download receipt ZIP"
            title="Download receipt ZIP"
          >
            <Download /> Download ZIP
          </button>
        </div>
      </div>
      {tab === 1 && (
        <section className="panel versus">
          {items.length > 1 && (
            <label>
              Compare candidate from
              <select
                value={comparing ? other : ""}
                onChange={(event) => setOther(Number(event.target.value))}
              >
                {!comparing && (
                  <option disabled value="">
                    Choose another receipt
                  </option>
                )}
                {items.map(
                  (b, i) =>
                    i !== selected && (
                      <option key={i} value={i}>
                        {b.source === "sample" ? "Sample · " : ""}
                        {b.name}
                      </option>
                    ),
                )}
              </select>
            </label>
          )}
          {comparing ? (
            <p>
              <code>{short(first)}</code> ({pretty(left.verdict)}) → <code>{short(p.head_sha)}</code> (
              {verdict})
            </p>
          ) : (
            <p>Open another ZIP to compare two candidates from the same project.</p>
          )}
          {drift.length > 0 && (
            <p className="alert">
              Comparison conditions differ or are missing — {drift.join(", ")}. Treat changes as observations
              only.
            </p>
          )}
        </section>
      )}
      {tab === 2 ? (
        <section className="panel environment">
          <h2>Recorded inputs</h2>
          {Object.entries({
            baseline: p.base_sha,
            candidate: p.head_sha,
            payload_sha256: current.digest,
            ...p.inputs,
            ...p.inputs?.settings,
            test_plan: p.plan,
          })
            .filter(([k]) => k !== "settings")
            .map(([k, v]) => (
              <div key={k}>
                <strong>{pretty(k)}</strong>
                {v && typeof v === "object" ? (
                  <pre>{JSON.stringify(v, null, 2)}</pre>
                ) : (
                  <code>{String(v ?? "Unavailable")}</code>
                )}
              </div>
            ))}
          {p.plan.engines.map((e) => (
            <div key={e}>
              <strong>{browsers[e]}</strong>
              <code>
                {[
                  ...new Set(
                    p.attempts
                      .filter((a) => a.engine === e)
                      .map((a) => a.browser_build?.version ?? "Unavailable"),
                  ),
                ].join(", ")}
              </code>
            </div>
          ))}
        </section>
      ) : tab === 1 && !comparing ? null : (
        <>
          <div className="evidence">
            <section className="panel outcomes">
              <div className="matrix-title">
                <h2>{comparing ? "Candidate comparison" : "Test outcomes"}</h2>
                <div className="segment">
                  {["All", "Changes", "Needs review"].map((label) => (
                    <button key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="matrix-tools">
                <input
                  type="search"
                  aria-label="Filter by case or browser"
                  placeholder="Find case or browser"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <span className="muted" role="status">
                  {search
                    ? `${visible.length} matching ${visible.length === 1 ? "row" : "rows"}`
                    : filter === "Needs review"
                      ? "Failed, missing or incomplete candidate checks."
                      : "Expand a browser to inspect both attempts."}
                </span>
              </div>
              <div className="line column-head">
                <span>Browser</span>
                <span>{comparing ? short(first) : "Baseline"}</span>
                <span>{comparing ? short(p.head_sha) : "Candidate"}</span>
                <span />
              </div>
              {Array.from(groups, ([id, group]) => (
                <div key={id}>
                  <div className="case">
                    <Layers />
                    <code>{id}</code>
                  </div>
                  {group.map((row) => (
                    <Pair
                      key={reference.digest + tab + row.engine}
                      row={row}
                      reference={reference}
                      current={current}
                    />
                  ))}
                </div>
              ))}
              {!visible.length && (
                <p className="inset muted" role="status">
                  {!rows.length
                    ? "No functional cases recorded."
                    : query.trim()
                      ? "No matching checks."
                      : filter === "Changes"
                        ? "No changed functional outcomes or assertions."
                        : "All candidate checks passed."}
                  {rows.length > 0 && (
                    <button
                      className="quiet compact"
                      onClick={() => {
                        setFilter("All");
                        setQuery("");
                      }}
                    >
                      Show all checks
                    </button>
                  )}
                </p>
              )}
            </section>
            <aside className="stats">
              <section className="panel">
                <h2>Candidate checks</h2>
                <div className="score">
                  <strong>
                    {passed}
                    <small> / {total}</small>
                  </strong>{" "}
                  passed
                </div>
                <div className="ticks">
                  {rows
                    .filter((r) => p.plan.engines.includes(r.engine) && p.plan.case_ids.includes(r.id))
                    .flatMap((r) => r.after)
                    .map((c, i) => (
                      <span key={i} className={c?.status} title={c?.status ?? "Missing"} />
                    ))}
                </div>
                <div className="stat">
                  <span>Execution</span>
                  {pretty(p.execution_state)}
                </div>
                <div className="stat">
                  <span>Attempts recorded</span>
                  {p.attempts.length} / {p.plan.engines.length * 4}
                </div>
                <div className="stat">
                  <span>Changed results</span>
                  {count}
                </div>
                <div className="stat">
                  <span>Runner</span>
                  <code>{p.inputs?.runner_platform ?? "Unknown"}</code>
                </div>
              </section>
              <section className="panel integrity">
                <h2>
                  <ShieldCheck />
                  Hashes match
                </h2>
                <p>
                  Payload and {Object.keys(p.artifacts).length} files checked locally. Use{" "}
                  <code>reprostamp verify</code> for full validation.
                </p>
              </section>
            </aside>
          </div>
          {p.plan.review != null && (
            <p className="notice">
              The matrix covers functional checks. See receipt.md in the ZIP for visual and accessibility
              results.
            </p>
          )}
          <Timings data={p} />
        </>
      )}
    </>
  );
}

function Pair({ row, reference, current }: { row: Row; reference: Bundle; current: Bundle }) {
  return (
    <details className="pair">
      <summary className="line">
        <span className="browser">
          <i className={row.engine} />
          {browsers[row.engine]}
        </span>
        {[row.before, row.after].map((outcomes, i) => (
          <span className="results" key={i}>
            {outcomes.map((c, j) => {
              const pass = c?.status === "passed",
                fail = c?.status === "assertion_failed";
              return (
                <span
                  key={j}
                  title={`Attempt ${j + 1} · ${pretty(c?.status ?? "missing")}`}
                  className={`result ${c?.status ?? "missing"}`}
                >
                  {pass ? <Check /> : fail ? <X /> : <CircleAlert />}
                  <span>{pass ? "Pass" : fail ? "Fail" : pretty(c?.status ?? "missing")}</span>
                </span>
              );
            })}
          </span>
        ))}
        <ChevronDown />
      </summary>
      <div className="expanded">
        {repeats.map((n, i) => (
          <div key={n}>
            <strong>Attempt {n}</strong>
            {[row.before[i], row.after[i]].map((c, j) => (
              <div key={j}>
                <b>{j ? "After" : "Before"}</b> · {pretty(c?.status ?? "missing")}{" "}
                {c && `· ${c.duration_ms} ms`}
                {c?.assertion && (
                  <p>
                    <code>{c.assertion.id}</code> expected <strong>{c.assertion.expected}</strong>, received{" "}
                    <strong>{c.assertion.actual ?? "unknown"}</strong>
                  </p>
                )}
                {c?.detail && <p>{c.detail}</p>}
                {c &&
                  Object.entries(c.artifacts).map(
                    ([kind, path]) =>
                      path && (
                        <Evidence key={path} path={path} bundle={j ? current : reference} kind={kind} />
                      ),
                  )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </details>
  );
}

function Evidence({ bundle, path, kind }: { bundle: Bundle; path: string; kind: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState("");
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  async function show() {
    const url = URL.createObjectURL(await artifact(bundle, path));
    if (kind === "trace") {
      const link = document.createElement("a");
      link.href = url;
      link.download = path.replaceAll("/", "-");
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } else {
      setPreview(url);
      dialog.current?.showModal();
    }
  }
  return (
    <>
      <button className="quiet compact" onClick={show}>
        {kind === "trace" ? "Download trace" : "View screenshot"}
      </button>
      {kind === "screenshot" && (
        <dialog ref={dialog} onClose={() => setPreview("")} aria-label="Failure screenshot">
          <div className="matrix-title">
            <code>{path}</code>
            <button className="outline" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </div>
          {preview && <img src={preview} alt="Recorded browser failure" style={{ width: "100%" }} />}
        </dialog>
      )}
    </>
  );
}

function Timings({ data }: { data: Bundle["data"] }) {
  const times = data.plan.engines.map((engine) => ({
    engine,
    values: sides.map((side) => {
      const attempts = data.attempts.filter((a) => a.engine === engine && a.side === side);
      return attempts.length === 2 && attempts.every((a) => a.status === "completed")
        ? attempts.reduce((sum, a) => sum + a.duration_ms, 0) / 2
        : null;
    }),
  }));
  const max = Math.max(1, ...times.flatMap((t) => t.values.map((v) => v ?? 0)));
  return (
    <section className="panel timings">
      <h2>
        <Clock3 />
        Mean attempt duration
      </h2>
      <p className="muted">Active receipt · two completed attempts per side, including runner overhead</p>
      {times.map((t) => (
        <div key={t.engine}>
          <strong>{browsers[t.engine]}</strong>
          {t.values.map((v, i) => (
            <div key={i}>
              {i ? "Candidate" : "Baseline"}
              <span>
                <i style={{ width: ((v ?? 0) / max) * 100 + "%" }} />
              </span>
              {v === null ? "—" : (v / 1000).toFixed(2) + " s"}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
