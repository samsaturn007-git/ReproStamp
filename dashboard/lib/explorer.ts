import { unzipSync } from "fflate";
import { z } from "zod";

const engine = z.enum(["chromium", "firefox", "webkit"]);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const commit = z.string().regex(/^[0-9a-f]{40}([0-9a-f]{24})?$/);
const id = z.string().regex(/^[a-zA-Z0-9_.-]{1,160}$/);
const result = z.object({
  artifacts: z.object({ screenshot: z.string().optional(), trace: z.string().optional() }),
  case_id: id,
  status: z.enum(["passed", "assertion_failed", "missing", "unsupported", "error"]),
  duration_ms: z.int().nonnegative(),
  detail: z.string().nullable(),
  assertion: z.object({ id: z.string(), actual: z.string().nullable(), expected: z.string() }).nullable(),
});
const receipt = z.object({
  schema_version: z.literal(1),
  payload_sha256: hash,
  payload: z.object({
    base_sha: commit.nullable(),
    head_sha: commit.nullable(),
    detail: z.string(),
    reason: z.string(),
    execution_state: z.enum(["completed", "incomplete", "blocked"]),
    verdict: z.enum(["VERIFIED", "FAILED", "INCONCLUSIVE", "POLICY_BLOCKED"]),
    plan: z.object({
      engines: z.array(engine).max(3),
      case_ids: z.array(id).max(500),
      review: z.unknown().optional(),
    }),
    inputs: z
      .object({
        runner_platform: z.string().nullable(),
        runner_image: z.string(),
        runner_contract: z.int(),
        repository_sha256: hash,
        profile_sha256: hash,
        oracle_sha256: hash,
        lockfile_sha256: z.object({ base: hash, head: hash }),
        settings: z.record(z.string(), z.union([z.string(), z.int()])),
      })
      .nullable(),
    attempts: z
      .array(
        z.object({
          engine,
          side: z.enum(["base", "head"]),
          number: z.union([z.literal(1), z.literal(2)]),
          status: z.enum(["completed", "incomplete"]),
          commit,
          detail: z.string().nullable(),
          duration_ms: z.int().nonnegative(),
          cases: z.array(result).max(500),
          browser_build: z.object({ version: z.string(), platform: z.string() }).nullable(),
        }),
      )
      .max(12),
    artifacts: z.record(z.string(), z.object({ sha256: hash, size: z.int().nonnegative() })),
  }),
});

export type Payload = z.infer<typeof receipt>["payload"];
export type Bundle = {
  source: "sample" | "run" | "file";
  data: Payload;
  digest: string;
  name: string;
  zip: Blob;
};
export const browsers = { chromium: "Chromium", firefox: "Firefox", webkit: "WebKit" };
export type Engine = keyof typeof browsers;
export const sides = ["base", "head"] as const;
export const repeats = [1, 2] as const;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map((key) => JSON.stringify(key) + ":" + canonical((value as Record<string, unknown>)[key]))
        .join(",") +
      "}"
    );
  if (typeof value === "number" && !Number.isSafeInteger(value)) throw Error();
  return JSON.stringify(value);
}

async function sha(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function validateMatrix(data: Payload) {
  const { engines, case_ids } = data.plan;
  const seen = new Set<string>();
  const complete = data.execution_state === "completed";
  if (
    (data.inputs && (!data.base_sha || !data.head_sha)) ||
    (data.execution_state === "blocked") !== (data.verdict === "POLICY_BLOCKED") ||
    new Set(engines).size !== engines.length ||
    new Set(case_ids).size !== case_ids.length ||
    (!complete && ["VERIFIED", "FAILED"].includes(data.verdict)) ||
    (complete && (!engines.length || !case_ids.length || data.attempts.length !== engines.length * 4)) ||
    (data.attempts.length && !data.inputs)
  )
    throw Error();
  for (const a of data.attempts) {
    const key = [a.engine, a.side, a.number].join("/");
    if (
      seen.has(key) ||
      !engines.includes(a.engine) ||
      a.commit !== data[`${a.side}_sha`] ||
      (complete && a.status !== "completed") ||
      (a.status === "completed" && a.cases.length !== case_ids.length) ||
      new Set(a.cases.map((c) => c.case_id)).size !== a.cases.length ||
      a.cases.some(
        (c) => !case_ids.includes(c.case_id) || (c.status === "assertion_failed") !== Boolean(c.assertion),
      )
    )
      throw Error();
    for (const c of a.cases) {
      const prefix = `${a.engine}/${a.side}/attempt-${a.number}/${c.case_id}/`;
      for (const [kind, path] of Object.entries(c.artifacts)) {
        if (
          path !== prefix + (kind === "trace" ? "trace.zip" : "screenshot.png") ||
          !Object.hasOwn(data.artifacts, path)
        )
          throw Error();
      }
    }
    seen.add(key);
  }
}

// A local preview checks hashes. The CLI remains authoritative for schema and path policy.
export async function openBundle(
  zip: Blob,
  name: string,
  source: Bundle["source"] = "file",
): Promise<Bundle> {
  if (zip.size > 32 * 1024 ** 2) throw Error();
  const names = new Set<string>();
  let budget = 64 * 1024 ** 2;
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()), {
    filter(entry) {
      if (
        !Number.isSafeInteger(entry.originalSize) ||
        entry.originalSize < 0 ||
        (entry.compression === 0 && entry.size !== entry.originalSize)
      )
        throw Error();
      budget -= entry.originalSize;
      if (
        budget < 0 ||
        names.size >= 1024 ||
        names.has(entry.name) ||
        !/^[a-zA-Z0-9_.\/-]+$/.test(entry.name) ||
        entry.name.split("/").some((p) => !p || p === "." || p === "..") ||
        (entry.name === "receipt.json" && entry.originalSize > 2 * 1024 ** 2)
      )
        throw Error();
      names.add(entry.name);
      return true;
    },
  });
  const raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(files["receipt.json"]));
  const { payload: data, payload_sha256: digest } = receipt.parse(raw);
  validateMatrix(data);
  if (
    (await sha(new TextEncoder().encode(canonical(raw.payload)))) !== digest ||
    !names.has("receipt.md") ||
    names.size !== Object.keys(data.artifacts).length + 1
  )
    throw Error();
  for (const [path, artifact] of Object.entries(data.artifacts)) {
    if (
      path === "receipt.json" ||
      !names.has(path) ||
      files[path].length !== artifact.size ||
      (await sha(files[path])) !== artifact.sha256
    )
      throw Error();
  }
  return { data, digest, name, zip, source };
}

export async function artifact(bundle: Bundle, path: string) {
  const files = unzipSync(new Uint8Array(await bundle.zip.arrayBuffer()), { filter: (e) => e.name === path });
  return new Blob([new Uint8Array(files[path])], {
    type: path.endsWith(".png") ? "image/png" : "application/zip",
  });
}

export function cell(p: Payload, engine: Engine, id: string, side: "base" | "head", n: number) {
  return p.attempts
    .find((a) => a.engine === engine && a.side === side && a.number === n)
    ?.cases.find((c) => c.case_id === id);
}

export function compare(left: Payload, right: Payload, candidates: boolean) {
  const side = candidates ? "head" : "base";
  const engines = [...new Set([...left.plan.engines, ...right.plan.engines])];
  const cases = [...new Set([...left.plan.case_ids, ...right.plan.case_ids])];
  const rows = cases.flatMap((id) =>
    engines.map((engine) => {
      const before = repeats.map((n) => cell(left, engine, id, side, n));
      const after = repeats.map((n) => cell(right, engine, id, "head", n));
      const changes = before.filter(
        (c, i) =>
          c?.status !== after[i]?.status || canonical(c?.assertion) !== canonical(after[i]?.assertion),
      ).length;
      return { id, engine, before, after, changes };
    }),
  );
  return rows;
}

export function differences(a: Payload, b: Payload) {
  const builds = (p: Payload) =>
    [...new Set(p.attempts.map((t) => t.engine + "/" + canonical(t.browser_build)))].sort();
  const fields = [
    "runner_platform",
    "runner_image",
    "runner_contract",
    "repository_sha256",
    "profile_sha256",
    "oracle_sha256",
    "lockfile_sha256",
    "settings",
  ] as const;
  return [
    ...(a.execution_state !== "completed" || b.execution_state !== "completed"
      ? ["incomplete execution"]
      : []),
    ...(!a.inputs || !b.inputs ? ["missing inputs"] : []),
    ...(a.base_sha !== b.base_sha ? ["baseline"] : []),
    ...(canonical(a.plan) !== canonical(b.plan) ? ["test plan"] : []),
    ...(canonical(builds(a)) !== canonical(builds(b)) ? ["browser builds"] : []),
    ...fields
      .filter((k) => canonical(a.inputs?.[k]) !== canonical(b.inputs?.[k]))
      .map((k) => k.replace("_sha256", "").replaceAll("_", " ")),
  ];
}
