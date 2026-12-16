import { build } from "esbuild";
import { copyFile, mkdir, rm } from "node:fs/promises";

// Start clean and publish only the browser entry point and its public assets.
const out = "dist/pages";
await rm(out, { recursive: true, force: true });
await mkdir(out + "/explore", { recursive: true });
await build({
  entryPoints: ["pages-site/main.tsx"],
  outfile: out + "/explorer.js",
  bundle: true,
  minify: true,
  target: "es2022",
  define: { "process.env.NODE_ENV": '"production"' },
});
await copyFile("pages-site/index.html", out + "/index.html");
await copyFile("public/reprostamp.svg", out + "/reprostamp.svg");
await copyFile("../docs/images/social-preview.png", out + "/social-preview.png");
await copyFile("../docs/images/social-preview.jpg", out + "/social-preview.jpg");
for (const file of ["checkout-receipt.zip", "checkout-ineffective.zip", "checkout-amd64.zip"]) {
  await copyFile("../docs/demo/" + file, out + "/explore/" + file);
}
