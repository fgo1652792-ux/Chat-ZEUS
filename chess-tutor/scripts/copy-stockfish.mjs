import { createRequire } from "node:module";
import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const packageDir = dirname(require.resolve("stockfish/package.json"));
const binDir = join(packageDir, "bin");
const output = new URL("../public/engine/", import.meta.url);
await mkdir(output, { recursive: true });
for (const file of ["stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm"]) {
  await copyFile(join(binDir, file), new URL(file, output));
}
console.log("Prepared the single-threaded Stockfish 19 browser engine.");
