import { Chess } from "chess.js";
import { ChessRoom } from "./ChessRoom.js";
import { Matchmaker } from "./Matchmaker.js";
import { handleSocialApi, profileFromToken } from "./profileApi.js";
export { ChessRoom, Matchmaker };

const APP_HTML = __APP_HTML__;
const RESOURCE_URI = "ui://zeus-chess/board-v1";

const STATIC_BASE="https://raw.githubusercontent.com/fgo1652792-ux/Chat-ZEUS/feature/zeus-chess-platform/chess-tutor/dist";
function staticHeaders(path,upstream){
  const headers=new Headers(upstream||{});
  const ext=path.split(".").pop()?.toLowerCase();
  const types={html:"text/html; charset=utf-8",js:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",svg:"image/svg+xml",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",ico:"image/x-icon",json:"application/json; charset=utf-8",webmanifest:"application/manifest+json; charset=utf-8",wasm:"application/wasm",woff2:"font/woff2",woff:"font/woff",ttf:"font/ttf",txt:"text/plain; charset=utf-8"};
  if(types[ext])headers.set("content-type",types[ext]);
  headers.set("cross-origin-opener-policy","same-origin");
  headers.set("cross-origin-embedder-policy","require-corp");
  headers.set("cross-origin-resource-policy","same-origin");
  headers.set("x-content-type-options","nosniff");
  headers.set("cache-control",path.startsWith("/assets/")?"public, max-age=31536000, immutable":"no-cache");
  return headers;
}
async function serveStatic(request,url){
  if(request.method!=="GET"&&request.method!=="HEAD")return new Response("Not found",{status:404});
  if(url.pathname==="/"||url.pathname==="/index.html"){
    return new Response(request.method==="HEAD"?null:APP_HTML,{headers:staticHeaders("/",{"content-type":"text/html; charset=utf-8"})});
  }
  const target=STATIC_BASE+url.pathname;
  try{
    const upstream=await fetch(target,{cf:{cacheEverything:true,cacheTtl:url.pathname.startsWith("/assets/")?31536000:300}});
    if(upstream.status===404){
      return new Response(request.method==="HEAD"?null:APP_HTML,{headers:staticHeaders("/",{"content-type":"text/html; charset=utf-8"})});
    }
    return new Response(request.method==="HEAD"?null:upstream.body,{status:upstream.status,headers:staticHeaders(url.pathname,upstream.headers)});
  }catch{
    return new Response("Static asset unavailable",{status:502,headers:{"content-type":"text/plain; charset=utf-8"}});
  }
}

const VALUES = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };
const PIECES_AR = { p: "الجندي", n: "الحصان", b: "الفيل", r: "القلعة", q: "الوزير", k: "الملك" };
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "content-type, mcp-session-id",
  "access-control-expose-headers": "Mcp-Session-Id",
  "cache-control": "no-store"
};

function json(data, status=200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "content-type": "application/json; charset=utf-8" } });
}

function evaluate(game) {
  let score = 0;
  const board = game.board();
  for (let r=0; r<8; r++) for (let f=0; f<8; f++) {
    const p = board[r][f];
    if (!p) continue;
    const sign = p.color === "b" ? 1 : -1;
    const advance = p.color === "b" ? r : 7-r;
    const center = 7 - (Math.abs(3.5-r) + Math.abs(3.5-f));
    let positional = 0;
    if (p.type === "n" || p.type === "b") positional += center * 5;
    if (p.type === "p") positional += advance * 3 + center * 1.5;
    if (p.type === "q") positional += center * 1.5;
    score += sign * (VALUES[p.type] + positional);
  }
  if (game.isCheck()) score += game.turn() === "w" ? 22 : -22;
  return score;
}

function minimax(game, depth, alpha, beta) {
  if (depth <= 0 || game.isGameOver()) return evaluate(game);
  const maximizing = game.turn() === "b";
  const moves = game.moves({ verbose: true });
  if (!moves.length) return evaluate(game);
  let best = maximizing ? -Infinity : Infinity;
  for (const move of moves) {
    const next = new Chess(game.fen());
    next.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
    const score = minimax(next, depth - 1, alpha, beta);
    if (maximizing) { best = Math.max(best, score); alpha = Math.max(alpha, best); }
    else { best = Math.min(best, score); beta = Math.min(beta, best); }
    if (beta <= alpha) break;
  }
  return best;
}

function chooseBlackMove(game) {
  const moves = game.moves({ verbose: true });
  if (!moves.length) return null;
  let best = null;
  let bestScore = -Infinity;
  for (const move of moves) {
    const next = new Chess(game.fen());
    const played = next.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
    let score = minimax(next, 2, -Infinity, Infinity);
    if (played.captured) score += VALUES[played.captured] * 0.12;
    if (played.san.includes("+")) score += 18;
    if (played.san.includes("#")) score += 100000;
    if (score > bestScore) { bestScore = score; best = played; }
  }
  return best ? { from: best.from, to: best.to, promotion: best.promotion || "q", san: best.san, piece: best.piece, captured: best.captured || null } : null;
}

function processMove(payload) {
  const previousFen = String(payload?.previousFen || "");
  const move = payload?.move || {};
  const game = new Chess(previousFen);
  if (game.turn() !== "w") throw new Error("يجب أن تكون النقلة من الأبيض.");
  const playerMove = game.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
  if (!playerMove) throw new Error("النقلة غير قانونية.");
  if (payload.fen && game.fen() !== payload.fen) throw new Error("وضعية الرقعة لا تطابق النقلة المرسلة.");
  const blackMove = chooseBlackMove(game);
  const pieceName = PIECES_AR[playerMove.piece] || "القطعة";
  const playerText = `حرّكتَ ${pieceName} من ${playerMove.from} إلى ${playerMove.to}${playerMove.captured ? " وأخذتَ قطعة من الخصم" : ""}.`;
  let blackText = "انتهت المباراة.";
  if (blackMove) {
    const blackPieceName = PIECES_AR[blackMove.piece] || "القطعة";
    blackText = `ردّ الأسود بتحريك ${blackPieceName} من ${blackMove.from} إلى ${blackMove.to}${blackMove.captured ? "، وأخذ قطعة" : ""}.`;
    game.move({ from: blackMove.from, to: blackMove.to, promotion: blackMove.promotion });
  }
  return {
    explanation: `${playerText} ${blackText} سأشرح لك الفكرة التكتيكية في المحادثة، ويمكنك الآن رؤية الوضع الجديد على الرقعة.`,
    playerMove: { from: playerMove.from, to: playerMove.to, san: playerMove.san, piece: playerMove.piece, captured: playerMove.captured || null },
    blackMove,
    fen: game.fen(),
    pgn: game.pgn(),
    history: game.history(),
    gameOver: game.isGameOver(),
    turn: game.turn()
  };
}

const toolSchemas = {
  open_chess_tutor: {
    name: "open_chess_tutor",
    title: "Open Zeus Chess",
    description: "افتح منصة Zeus Chess التفاعلية لتشغيل الرقعة واللعب والتدريب والتحليل. استخدمها عندما يريد المستخدم فتح منصة الشطرنج.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    outputSchema: { type: "object", properties: { fen: { type: "string" }, pgn: { type: "string" }, instructions: { type: "string" } }, required: ["fen","pgn","instructions"] },
    _meta: { ui: { resourceUri: RESOURCE_URI, visibility: ["model","app"] }, "openai/outputTemplate": RESOURCE_URI }
  },
  submit_chess_move: {
    name: "submit_chess_move",
    title: "Validate chess move",
    description: "Validate a white player's chess move from previousFen, calculate a legal black reply, and return the complete updated position. Explain the move in Arabic for a complete beginner.",
    inputSchema: {
      type: "object",
      properties: {
        previousFen: { type: "string" },
        fen: { type: "string" },
        move: { type: "object", properties: { from: { type: "string" }, to: { type: "string" }, promotion: { type: "string" } }, required: ["from","to"], additionalProperties: false },
        pgn: { type: "string" }
      },
      required: ["previousFen","move"],
      additionalProperties: false
    },
    outputSchema: {
      type: "object",
      properties: {
        explanation: { type: "string" },
        playerMove: { type: "object" },
        blackMove: { type: ["object","null"] },
        fen: { type: "string" },
        pgn: { type: "string" },
        history: { type: "array", items: { type: "string" } },
        gameOver: { type: "boolean" },
        turn: { type: "string" }
      },
      required: ["explanation","fen","pgn","history","gameOver","turn"]
    },
    _meta: { ui: { visibility: ["model","app"] } }
  }
};

function rpcResult(id, result) { return { jsonrpc: "2.0", id, result }; }
function rpcError(id, code, message) { return { jsonrpc: "2.0", id, error: { code, message } }; }

async function handleMcp(request) {
  const body = await request.json();
  if (Array.isArray(body)) return json(body.map(item => handleRpc(item, request)));
  const response = handleRpc(body, request);
  if (!response) return new Response(null, { status: 202, headers: cors });
  return json(response);
}

function handleRpc(message, request) {
  const { id, method, params = {} } = message || {};
  if (!method) return rpcError(id ?? null, -32600, "Invalid Request");
  if (method === "notifications/initialized" || method === "notifications/cancelled") return null;
  if (method === "ping") return rpcResult(id, {});
  if (method === "initialize") {
    return rpcResult(id, {
      protocolVersion: params.protocolVersion || "2025-03-26",
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: "zeus-chess-platform", version: "0.5.0" },
      instructions: "منصة Zeus Chess متكاملة. استخدم لوحة الشطرنج التفاعلية، وحالة FEN/PGN وأدوات النقلات لمساعدة اللاعب بالعربية. اشرح للمبتدئ خطوة بخطوة."
    });
  }
  if (method === "tools/list") return rpcResult(id, { tools: Object.values(toolSchemas) });
  if (method === "resources/list") return rpcResult(id, { resources: [{ uri: RESOURCE_URI, name: "ZEUS CHESS Platform", mimeType: "text/html;profile=mcp-app", description: "واجهة منصة شطرنج تفاعلية كاملة." }] });
  if (method === "resources/read") {
    if (params.uri !== RESOURCE_URI) return rpcError(id, -32002, "Resource not found");
    const origin = new URL(request.url).origin;
    const appHtml = APP_HTML.replace("<head>", `<head><base href="${origin}/">`);
    return rpcResult(id, { contents: [{ uri: RESOURCE_URI, mimeType: "text/html;profile=mcp-app", text: appHtml }] });
  }
  if (method === "tools/call") {
    try {
      if (params.name === "open_chess_tutor") {
        const content = "افتح رقعة الشطرنج التفاعلية. أنت تلعب بالأبيض، ووصلنا إلى بداية النقلة الرابعة.";
        return rpcResult(id, {
          content: [{ type: "text", text: content }],
          structuredContent: {
            fen: "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
            pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6",
            instructions: "أنت تلعب بالأبيض. المس القطعة أو اسحبها إلى مربعها الجديد."
          }
        });
      }
      if (params.name === "submit_chess_move") {
        const result = processMove(params.arguments || {});
        return rpcResult(id, { content: [{ type: "text", text: result.explanation }], structuredContent: result });
      }
      return rpcError(id, -32601, "Unknown tool");
    } catch (error) {
      return rpcResult(id, { isError: true, content: [{ type: "text", text: error?.message || "تعذّر اعتماد النقلة." }] });
    }
  }
  return rpcError(id ?? null, -32601, "Method not found");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(APP_HTML, { headers: { ...cors, "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
    }
    if (url.pathname === "/health") return json({ ok: true, service: "zeus-chess-platform", mcp: "/mcp" });
    if (url.pathname === "/api/ai/proxy" && request.method === "POST") {
      try {
        const body = await request.json();
        const target = new URL(String(body.url || ""));
        const host = target.hostname.toLowerCase();
        const octets = host.split(".").map(Number);
        const privateIp = octets.length === 4 && (octets[0] === 10 || octets[0] === 127 || (octets[0] === 169 && octets[1] === 254) || (octets[0] === 192 && octets[1] === 168) || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31));
        if (target.protocol !== "https:" || host === "localhost" || host === "[::1]" || host === "0.0.0.0" || host.endsWith(".local") || host.endsWith(".internal") || privateIp) return json({ error: "عنوان المزود يجب أن يكون HTTPS عاماً." }, 400);
        if (!(target.pathname.endsWith("/models") || target.pathname.endsWith("/chat/completions"))) return json({ error: "المسار غير مسموح عبر الوكيل." }, 400);
        const method = body.method === "GET" ? "GET" : "POST";
        const headers = new Headers({ accept: "application/json, text/event-stream" });
        if (body.apiKey) headers.set("authorization", "Bearer " + String(body.apiKey));
        if (method === "POST") headers.set("content-type", "application/json");
        const upstream = await fetch(target.toString(), { method, headers, body: method === "POST" ? JSON.stringify(body.body || {}) : undefined });
        const responseHeaders = new Headers();
        responseHeaders.set("content-type", upstream.headers.get("content-type") || "application/json");
        responseHeaders.set("cache-control", "no-store");
        responseHeaders.set("access-control-allow-origin", "*");
        return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
      } catch (error) { return json({ error: error?.message || "تعذّر الاتصال بمزود النموذج." }, 400); }
    }
    if (url.pathname.startsWith("/api/profile") || url.pathname.startsWith("/api/leaderboard") || url.pathname.startsWith("/api/tournaments") || url.pathname.startsWith("/api/clubs") || url.pathname.startsWith("/api/friends")) {
      try { return await handleSocialApi(request, env, url); }
      catch (error) { return json({ error: error?.message || "تعذّر تنفيذ الطلب." }, 500); }
    }
    if (url.pathname === "/api/matchmaking/ws") {
      if (!env?.MATCHMAKER || !env?.CHESS_ROOM) return json({ error: "خدمة المطابقة غير مهيأة." }, 503);
      const baseSeconds = Math.max(0, Math.min(7200, Number(url.searchParams.get("baseSeconds") || 600)));
      const incrementSeconds = Math.max(0, Math.min(60, Number(url.searchParams.get("incrementSeconds") || 0)));
      const authToken = url.searchParams.get("auth") || "";
      const profile = authToken ? await profileFromToken(env, authToken) : null;
      if (authToken && !profile) return json({ error: "رمز الملف الشخصي غير صالح." }, 401);
      const queueId = baseSeconds + "-" + incrementSeconds;
      const stub = env.MATCHMAKER.get(env.MATCHMAKER.idFromName(queueId));
      const matchUrl = new URL("https://matchmaker/queue" + url.search);
      matchUrl.searchParams.delete("auth");
      if (profile) {
        matchUrl.searchParams.set("userId", profile.id);
        matchUrl.searchParams.set("rating", String(profile.rating));
        matchUrl.searchParams.set("name", profile.display_name);
      }
      return stub.fetch(new Request(matchUrl, request));
    }
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      if (!env?.CHESS_ROOM) return json({ error: "خدمة الغرف غير مهيأة." }, 503);
      try {
        const body = await request.json();
        const roomId = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
        const stub = env.CHESS_ROOM.get(env.CHESS_ROOM.idFromName(roomId));
        const init = await stub.fetch("https://room/init", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...body, roomId })
        });
        if (!init.ok) return json({ error: "تعذّر إنشاء الغرفة." }, 500);
        return json({ roomId, state: await init.json() }, 201);
      } catch (error) { return json({ error: error?.message || "تعذّر إنشاء الغرفة." }, 400); }
    }
    const roomParts = url.pathname.split("/").filter(Boolean);
    if (roomParts[0] === "api" && roomParts[1] === "rooms" && roomParts[2]) {
      if (!env?.CHESS_ROOM) return json({ error: "خدمة الغرف غير مهيأة." }, 503);
      const roomId = roomParts[2].toUpperCase();
      if (!/^[A-Z0-9]{6,12}$/.test(roomId)) return json({ error: "رمز الغرفة غير صالح." }, 400);
      const stub = env.CHESS_ROOM.get(env.CHESS_ROOM.idFromName(roomId));
      if (roomParts[3] === "ws") {
        const authToken = url.searchParams.get("auth") || "";
        const profile = authToken ? await profileFromToken(env, authToken) : null;
        if (authToken && !profile) return json({ error: "رمز الملف الشخصي غير صالح." }, 401);
        const roomUrl = new URL("https://room/ws");
        for (const key of ["name", "token", "color"]) {
          const value = url.searchParams.get(key);
          if (value) roomUrl.searchParams.set(key, value);
        }
        if (profile) {
          roomUrl.searchParams.set("userId", profile.id);
          roomUrl.searchParams.set("name", profile.display_name);
        }
        return stub.fetch(new Request(roomUrl, request));
      }
      if (request.method === "GET") return stub.fetch(new Request("https://room/state", request));
      return json({ error: "طريقة غير مدعومة." }, 405);
    }
    if (url.pathname === "/api/coach" && request.method === "POST") {
      try { return json(processMove(await request.json())); }
      catch (error) { return json({ error: error?.message || "Invalid move" }, 400); }
    }
    if (url.pathname === "/mcp" && request.method === "POST") {
      try { return await handleMcp(request); }
      catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
    }
    if (url.pathname === "/mcp" && request.method === "GET") {
      return new Response("MCP Streamable HTTP endpoint. Send JSON-RPC requests with POST.", { status: 405, headers: { ...cors, "content-type": "text/plain" } });
    }
    if (env?.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not found", { status: 404, headers: cors });
  }
};