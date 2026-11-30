import assert from "node:assert/strict";

const base = process.env.ZEUS_TEST_URL || "http://127.0.0.1:8787";
async function post(path, body) {
  return fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}
const health = await fetch(base + "/health");
assert.equal(health.status, 200, "worker health endpoint should respond");
assert.equal((await health.json()).ok, true);

const initialFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const valid = await post("/api/coach", {
  previousFen: initialFen,
  move: { from: "e2", to: "e4" },
  fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
});
assert.equal(valid.status, 200, "legal move should be accepted");
const game = await valid.json();
assert.ok(game.blackMove?.from && game.blackMove?.to, "legacy coach endpoint should return a legal reply");

const invalid = await post("/api/coach", { previousFen: initialFen, move: { from: "e2", to: "e5" } });
assert.equal(invalid.status, 400, "illegal move should be rejected");

const initialized = await post("/mcp", { jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-03-26"} });
const initData = await initialized.json();
assert.equal(initData.result.serverInfo.name, "zeus-chess-platform");

const listed = await post("/mcp", { jsonrpc:"2.0",id:2,method:"tools/list" });
const tools = (await listed.json()).result.tools;
assert.ok(tools.some(tool => tool.name === "open_chess_tutor"));
assert.ok(tools.some(tool => tool.name === "submit_chess_move"));

const resource = await post("/mcp", { jsonrpc:"2.0",id:3,method:"resources/read",params:{uri:"ui://zeus-chess/board-v1"} });
const resourceData = await resource.json();
assert.match(resourceData.result.contents[0].text, /ZEUS CHESS/);

const matchmaking = await fetch(base + "/api/matchmaking/ws");
assert.equal(matchmaking.status, 400, "matchmaking endpoint should require a WebSocket upgrade");

const created = await post("/api/rooms", { baseSeconds:300, incrementSeconds:2 });
assert.equal(created.status, 201, "a new multiplayer room should be created");
const room = await created.json();
assert.match(room.roomId, /^[A-Z0-9]{8}$/);
assert.equal(room.state.status, "waiting");
const roomState = await fetch(base + "/api/rooms/" + room.roomId);
assert.equal(roomState.status, 200);
const snapshot = await roomState.json();
assert.equal(snapshot.roomId, room.roomId);
assert.equal(snapshot.fen, initialFen);
assert.equal(snapshot.status, "waiting");

console.log("Worker health, legal-move API, MCP tools/resource, Durable Object room creation and state: PASS");
