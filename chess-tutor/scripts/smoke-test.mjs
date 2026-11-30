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

const profileResponse = await post("/api/profile", { displayName: "Zeus Test" });
assert.equal(profileResponse.status, 201, "guest profile should be created in D1");
const profileData = await profileResponse.json();
assert.ok(profileData.profile?.id && profileData.token, "profile response should include identity and recovery token");
const meResponse = await fetch(base + "/api/profile/me", { headers: { authorization: "Bearer " + profileData.token } });
assert.equal(meResponse.status, 200, "profile token should authenticate");
const meData = await meResponse.json();
assert.equal(meData.profile.id, profileData.profile.id);
const tournamentResponse = await fetch(base + "/api/tournaments", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + profileData.token }, body: JSON.stringify({ title: "Smoke Tournament", format: "arena", baseSeconds: 180, maxPlayers: 8 }) });
assert.equal(tournamentResponse.status, 201, "authenticated user should create a tournament");
const tournamentData = await tournamentResponse.json();
const secondProfileResponse = await post("/api/profile", { displayName: "Zeus Opponent" });
const secondProfile = await secondProfileResponse.json();
const joinTournament = await fetch(base + "/api/tournaments/" + tournamentData.tournament.id + "/join", { method: "POST", headers: { authorization: "Bearer " + secondProfile.token } });
assert.equal(joinTournament.status, 200, "second player should join tournament");
const startTournament = await fetch(base + "/api/tournaments/" + tournamentData.tournament.id + "/start", { method: "POST", headers: { authorization: "Bearer " + profileData.token } });
assert.equal(startTournament.status, 201, "creator should start the tournament and create pairings");
const startData = await startTournament.json();
assert.equal(startData.matches.length, 1, "two players should be paired into one match");
const tournamentDetail = await fetch(base + "/api/tournaments/" + tournamentData.tournament.id);
assert.equal(tournamentDetail.status, 200);
assert.equal((await tournamentDetail.json()).matches.length, 1);
const clubResponse = await fetch(base + "/api/clubs", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + profileData.token }, body: JSON.stringify({ name: "Smoke Club", description: "Test club" }) });
assert.equal(clubResponse.status, 201, "profile should create a club");
const clubData = await clubResponse.json();
const joinClub = await fetch(base + "/api/clubs/" + clubData.club.id + "/join", { method: "POST", headers: { authorization: "Bearer " + secondProfile.token } });
assert.equal(joinClub.status, 200, "second profile should join public club");
const friendRequest = await fetch(base + "/api/friends", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + profileData.token }, body: JSON.stringify({ username: secondProfile.profile.username }) });
assert.equal(friendRequest.status, 201, "player should be able to send a friend request");
const friendAccept = await fetch(base + "/api/friends/" + profileData.profile.id + "/accept", { method: "POST", headers: { authorization: "Bearer " + secondProfile.token } });
assert.equal(friendAccept.status, 200, "recipient should accept friend request");
const leaderboardResponse = await fetch(base + "/api/leaderboard");
assert.equal(leaderboardResponse.status, 200);
assert.ok((await leaderboardResponse.json()).players.some(player => player.id === profileData.profile.id));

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

console.log("Worker health, legal-move API, MCP tools/resource, D1 profiles, friends, clubs, tournament pairing, and Durable Object room creation: PASS");
