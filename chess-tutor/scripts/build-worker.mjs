import { readFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { build } from "esbuild";

const htmlPath = new URL("../dist/index.html", import.meta.url);
let html = await readFile(htmlPath, "utf8");
const cssPath = html.match(/href="([^"]+\.css)"/)?.[1];
const jsPath = html.match(/src="([^"]+\.js)"/)?.[1];
if (!cssPath || !jsPath) throw new Error("Vite output assets were not found.");
const css = await readFile(new URL("../dist/" + cssPath.replace(/^\//, ""), import.meta.url), "utf8");
const js = await readFile(new URL("../dist/" + jsPath.replace(/^\//, ""), import.meta.url), "utf8");
html = html
  .replace(/<link[^>]+href="[^"]+\.css"[^>]*>/, `<style>\n${css}\n</style>`)
  .replace(/<script[^>]+src="[^"]+\.js"[^>]*><\/script>/, `<script type="module">\n${js}\n</script>`);
await mkdir(new URL("../worker/build/", import.meta.url), { recursive: true });
await build({
  entryPoints: [new URL("../worker/index.js", import.meta.url).pathname],
  bundle: true,
  format: "esm",
  platform: "browser",
  external: ["cloudflare:workers"],
  target: "es2022",
  minify: true,
  outfile: new URL("../worker/build/index.js", import.meta.url).pathname,
  define: { __APP_HTML__: JSON.stringify(html) }
});
console.log("Bundled Zeus Worker with chess UI, realtime room API, and MCP endpoint.");
