import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Only these reviewed public bundles can be served without an owner session.
export async function GET(_: Request, context: { params: Promise<{ sample: string }> }) {
  const { sample } = await context.params;
  if (!["checkout-receipt.zip", "checkout-ineffective.zip", "checkout-amd64.zip"].includes(sample))
    return new Response(null, { status: 404 });
  const bytes = await readFile(join(process.cwd(), "../docs/demo", sample));
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/zip" } });
}
