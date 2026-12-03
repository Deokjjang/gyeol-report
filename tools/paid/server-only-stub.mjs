// 도구 실행용: Next가 별칭으로 풀어 주는 "server-only"를 tsx(CJS · ESM 둘 다)에서 빈 모듈로 푼다(tools/publication-safety/bootstrap.mjs와 같은 뜻).
//   pnpm exec tsx --import ./tools/paid/server-only-stub.mjs <도구>
import Module, { register } from "node:module";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const EMPTY = require.resolve("next/dist/compiled/server-only/empty.js");
const resolve = Module._resolveFilename;
for (const ext of [".css", ".scss"]) Module._extensions[ext] = m => { m.exports = {}; };
Module._resolveFilename = function (request, ...rest) { return request === "server-only" ? EMPTY : resolve.call(this, request, ...rest); };
register(`data:text/javascript,export async function resolve(s, c, n) { return s === "server-only" ? { url: ${JSON.stringify(`file://${EMPTY}`)}, shortCircuit: true } : n(s, c); }`);
