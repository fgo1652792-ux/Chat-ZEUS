import assert from "node:assert/strict";
import worker from "../worker/build/index.js";

const initialFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const valid = await worker.fetch(new Request("https://local.test/api/coach", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    previousFen: initialFen,
    move: { from: "e2", to: "e4" },
    fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
  })
}));
assert.equal(valid.status, 200, "legal white move should be accepted");
const game = await valid.json();
assert.ok(game.blackMove?.from && game.blackMove?.to, "black reply should exist");
assert.equal(game.turn, "w", "black reply should return the turn to white");
assert.ok(game.fen.includes(" w "), "final position should be white to move");

const invalid = await worker.fetch(new Request("https://local.test/api/coach", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ previousFen: initialFen, move: { from: "e2", to: "e5" } })
}));
assert.equal(invalid.status, 400, "illegal white move should be rejected");

const initialized = await worker.fetch(new Request("https://local.test/mcp", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } })
}));
const initData = await initialized.json();
assert.equal(initData.result.serverInfo.name, "zeus-chess-platform");

const listed = await worker.fetch(new Request("https://local.test/mcp", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })
}));
const tools = (await listed.json()).result.tools;
assert.ok(tools.some(tool => tool.name === "open_chess_tutor"));
assert.ok(tools.some(tool => tool.name === "submit_chess_move"));

const resource = await worker.fetch(new Request("https://local.test/mcp", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "resources/read", params: { uri: "ui://zeus-chess/board-v1" } })
}));
const resourceData = await resource.json();
assert.match(resourceData.result.contents[0].text, /ZEUS CHESS/);
const roomApi = await worker.fetch(new Request("https://local.test/api/rooms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ baseSeconds: 300 }) }));
assert.equal(roomApi.status, 503, "room API should require its Durable Object binding in the unit smoke test");
console.log("Chess API, MCP tools, MCP App resource, and room routing: PASS");
