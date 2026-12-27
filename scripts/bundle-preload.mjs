import { build } from "esbuild"

await build({
  entryPoints: ["src/main/adblock-preload.ts"],
  outfile: "dist/main/adblock-preload.js",
  bundle: true,
  platform: "node",
  format: "cjs",
  external: ["electron"],
})
