import { useCallback, useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";

const OPENING_MOVES = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"];
const STORAGE_KEY = "zeus-chess-tutor-v1";
const PIECE_NAMES = { p: "الجندي", n: "الحصان", b: "الفيل", r: "القلعة", q: "الوزير", k: "الملك" };

function gameFromHistory(history) {
  const game = new Chess();
  for (const san of history) game.move(san);
  return game;
}
function initialHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (Array.isArray(saved) && saved.length >= OPENING_MOVES.length) {
      const replay = gameFromHistory(saved);
      if (replay.history().length === saved.length) return saved;
    }
  } catch {}
  return OPENING_MOVES;
}
function moveArabic(move) {
  const piece = PIECE_NAMES[move.piece] || "القطعة";
  return `حرّكتَ ${piece} من ${move.from} إلى ${move.to}${move.captured ? " وأخذتَ قطعة من الخصم" : ""}.`;
}

let rpcId = 0;
const pendingRpc = new Map();
function rpcRequest(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++rpcId;
    const timeout = window.setTimeout(() => {
      pendingRpc.delete(id);
      reject(new Error("انتهت مهلة اتصال مكوّن ChatGPT."));
    }, 12000);
    pendingRpc.set(id, {
      resolve: value => { window.clearTimeout(timeout); resolve(value); },
      reject: error => { window.clearTimeout(timeout); reject(error); }
    });
    window.parent.postMessage({ jsonrpc: "2.0", id, method, params }, "*");
  });
}
function rpcNotify(method, params) {
  window.parent.postMessage({ jsonrpc: "2.0", method, params }, "*");
}
if (window.parent !== window) {
  window.addEventListener("message", event => {
    if (event.source !== window.parent) return;
    const message = event.data;
    if (!message || message.jsonrpc !== "2.0" || typeof message.id !== "number") return;
    const pending = pendingRpc.get(message.id);
    if (!pending) return;
    pendingRpc.delete(message.id);
    if (message.error) pending.reject(message.error);
    else pending.resolve(message.result);
  });
}
const bridgeReady = window.parent !== window
  ? rpcRequest("ui/initialize", {
      appInfo: { name: "zeus-chess-tutor", version: "1.0.0" },
      appCapabilities: {},
      protocolVersion: "2026-01-26"
    }).then(result => { rpcNotify("ui/notifications/initialized", {}); return result; })
  : Promise.resolve(null);

export default function App() {
  const [history, setHistory] = useState(initialHistory);
  const [game, setGame] = useState(() => gameFromHistory(initialHistory()));
  const [orientation, setOrientation] = useState("white");
  const [status, setStatus] = useState("دورك الآن بالأبيض. المس قطعة بيضاء ثم اختر المربع الذي تريد نقلها إليه.");
  const [lastMove, setLastMove] = useState(null);
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [legalTargets, setLegalTargets] = useState([]);
  const [coachReply, setCoachReply] = useState("أهلاً بك! وصلنا إلى بداية النقلة الرابعة: لعبتَ e4 ثم e5 ثم Nf3 ثم Nc6 ثم Bc4 ثم Nf6. أنت الآن تلعب بالأبيض.");
  const [busy, setBusy] = useState(false);

  const fen = game.fen();
  const pgn = game.pgn();
  const turn = game.turn() === "w" ? "الأبيض" : "الأسود";
  const moves = useMemo(() => {
    const rows = [];
    for (let i = 0; i < history.length; i += 2) {
      rows.push({ number: Math.floor(i / 2) + 1, white: history[i], black: history[i + 1] || "" });
    }
    return rows;
  }, [history]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(history)); } catch {}
  }, [history]);

  const askCoach = useCallback(async (move, currentGame, previousFen) => {
    setBusy(true);
    setStatus("نقلتك قانونية. المدرّب يحسب ردّ الأسود...");
    const payload = {
      previousFen,
      fen: currentGame.fen(),
      pgn: currentGame.pgn(),
      move: { from: move.from, to: move.to, san: move.san, color: move.color, piece: move.piece, captured: move.captured || null },
      history: currentGame.history({ verbose: true }).map(m => ({ from: m.from, to: m.to, san: m.san, color: m.color, piece: m.piece })),
      learner: { language: "ar", level: "absolute-beginner", avoidCoordinateInput: true }
    };

    try {
      let data;
      if (window.parent !== window) {
        await bridgeReady;
        const response = await rpcRequest("tools/call", { name: "submit_chess_move", arguments: payload });
        if (response?.isError) throw new Error(response.content?.[0]?.text || "رفض الخادم النقلة.");
        data = response?.structuredContent;
      } else {
        const response = await fetch("/api/coach", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload)
        });
        data = await response.json();
        if (!response.ok) throw new Error(data.error || "تعذّر حساب الرد.");
      }

      if (!data) throw new Error("لم يصل ردّ صالح من المدرّب.");
      if (data.explanation) setCoachReply(data.explanation);
      if (data.blackMove) {
        const next = gameFromHistory(currentGame.history());
        const black = next.move(data.blackMove);
        if (!black || black.color !== "b") throw new Error("ردّ الأسود غير قانوني.");
        setGame(next);
        setHistory(next.history());
        setLastMove({ from: black.from, to: black.to });
        setSelectedSquare(null);
        setLegalTargets([]);
        setStatus(next.isGameOver() ? "انتهت المباراة." : "ردّ الأسود. دورك الآن بالأبيض.");

        if (window.parent !== window) {
          rpcNotify("ui/update-model-context", {
            content: [{ type: "text", text: `حالة مباراة الشطرنج الحالية بعد نقلة المستخدم وردّ الأسود. اشرح للمبتدئ بالعربية لماذا كانت نقلة الأبيض ${move.san} مهمة، وما الذي ينبغي أن ينتبه إليه في وضعية الرقعة التالية.` }],
            structuredContent: { fen: next.fen(), pgn: next.pgn(), lastWhiteMove: move.san, lastBlackMove: black.san, turn: next.turn() }
          });
          rpcNotify("ui/message", {
            role: "user",
            content: [{ type: "text", text: `لعبتُ ${move.san} بالأبيض، وردّ الأسود بـ ${black.san}. اشرح لي الآن بالعربية وبأسلوب مبتدئ تماماً: لماذا كانت نقلتي جيدة أو ضعيفة؟ ماذا حدث على الرقعة؟ وما الذي يجب أن ألاحظه قبل نقلتي التالية؟ الوضع الحالي FEN: ${next.fen()}، وسجل المباراة: ${next.pgn()}. لا تطلب مني كتابة إحداثيات؛ الرقعة ظاهرة أمامي.` }]
          });
        }
      } else {
        setStatus("تم حفظ النقلات. انتهت المباراة أو لم يعد هناك ردّ متاح.");
      }
    } catch (error) {
      setCoachReply(error?.message || "تعذّر الاتصال بالمدرّب.");
      setStatus("لم نعتمد ردّ الأسود. يمكنك التراجع عن نقلتك أو المحاولة مجدداً.");
    } finally {
      setBusy(false);
    }
  }, []);

  const makePlayerMove = useCallback((from, to) => {
    if (!from || !to || game.isGameOver() || game.turn() !== "w" || busy) return false;
    const previousFen = game.fen();
    const next = gameFromHistory(history);
    let move;
    try { move = next.move({ from, to, promotion: "q" }); }
    catch { move = null; }
    if (!move) {
      setStatus("هذه النقلة غير قانونية. اختر مربعاً آخر من المربعات المضيئة.");
      return false;
    }
    setGame(next);
    setHistory(next.history());
    setLastMove({ from: move.from, to: move.to });
    setSelectedSquare(null);
    setLegalTargets([]);
    setStatus(moveArabic(move));
    askCoach(move, next, previousFen);
    return true;
  }, [game, history, busy, askCoach]);

  const onSquareClick = useCallback(({ square }) => {
    if (busy || game.turn() !== "w" || game.isGameOver()) return;
    if (selectedSquare && legalTargets.includes(square)) {
      makePlayerMove(selectedSquare, square);
      return;
    }
    const piece = game.get(square);
    if (piece?.color === "w") {
      setSelectedSquare(square);
      setLegalTargets(game.moves({ square, verbose: true }).map(move => move.to));
      setStatus(`اخترتَ القطعة الموجودة في ${square}. المربعات المضيئة هي النقلات القانونية المتاحة لها.`);
    } else {
      setSelectedSquare(null);
      setLegalTargets([]);
    }
  }, [busy, game, selectedSquare, legalTargets, makePlayerMove]);

  const onPieceDrop = useCallback(({ sourceSquare, targetSquare }) => {
    if (!targetSquare) return false;
    return makePlayerMove(sourceSquare, targetSquare);
  }, [makePlayerMove]);

  const reset = () => {
    const next = gameFromHistory(OPENING_MOVES);
    setGame(next);
    setHistory(OPENING_MOVES);
    setLastMove(null);
    setSelectedSquare(null);
    setLegalTargets([]);
    setCoachReply("أعدنا وضعية الدرس إلى بداية النقلة الرابعة. أنت تلعب بالأبيض.");
    setStatus("دورك الآن بالأبيض.");
  };

  const undo = () => {
    if (history.length <= OPENING_MOVES.length) return;
    const removeCount = history.length % 2 === 0 ? 2 : 1;
    const nextHistory = history.slice(0, Math.max(OPENING_MOVES.length, history.length - removeCount));
    const next = gameFromHistory(nextHistory);
    setGame(next);
    setHistory(nextHistory);
    setLastMove(null);
    setSelectedSquare(null);
    setLegalTargets([]);
    setStatus("تراجعت عن آخر نقلة.");
  };

  const squareStyles = {
    ...(lastMove ? {
      [lastMove.from]: { backgroundColor: "rgba(235, 190, 76, .48)" },
      [lastMove.to]: { backgroundColor: "rgba(235, 190, 76, .62)" }
    } : {}),
    ...(selectedSquare ? { [selectedSquare]: { backgroundColor: "rgba(107, 164, 221, .65)" } } : {}),
    ...Object.fromEntries(legalTargets.map(square => [square, { background: "radial-gradient(circle, rgba(40,70,45,.55) 22%, transparent 25%)" }]))
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark">♞</div>
        <div><div className="eyebrow">ZEUS LEARNING LAB</div><h1>مدرّب الشطرنج</h1></div>
        <span className="live-pill"><i /> درس مباشر</span>
      </header>

      <section className="intro">
        <div><span className="eyebrow">المباراة التعليمية</span><h2>تعلّم بالنظر واللعب</h2><p>المس القطعة ثم المس أحد المربعات المضيئة، أو اسحب القطعة إلى مكانها الجديد.</p></div>
        <div className="turn-card"><span>الدور الحالي</span><strong>{turn}</strong><small>أنت تلعب بالأبيض</small></div>
      </section>

      <div className="workspace">
        <section className="board-panel">
          <div className="board-heading"><div><strong>رقعة المباراة</strong><span>الأبيض في الأسفل</span></div><button className="subtle-button" onClick={() => setOrientation(v => v === "white" ? "black" : "white")}>↻ تدوير الرقعة</button></div>
          <div className="board-wrap">
            <Chessboard options={{
              position: fen,
              boardOrientation: orientation,
              onPieceDrop,
              onSquareClick,
              allowDragging: !busy && game.turn() === "w" && !game.isGameOver(),
              animationDuration: 180,
              boardStyle: { borderRadius: "12px", overflow: "hidden" },
              darkSquareStyle: { backgroundColor: "#71836f" },
              lightSquareStyle: { backgroundColor: "#e8dcc6" },
              squareStyles
            }} />
          </div>
          <div className="status-line"><span className="status-dot" />{busy ? "جارٍ حساب الرد..." : status}</div>
          <div className="board-actions"><button onClick={undo} disabled={history.length <= OPENING_MOVES.length}>تراجع عن دور</button><button onClick={reset}>إعادة وضعية الدرس</button></div>
        </section>

        <aside className="lesson-column">
          <section className="coach-card">
            <div className="card-title"><span className="coach-avatar">✦</span><div><strong>شرح المدرّب</strong><small>مبسّط للمبتدئين</small></div><span className="connection-dot" /></div>
            <p className="coach-text">{coachReply}</p>
            <div className="coach-note">سأشرح لك اسم القطعة، مكان انتقالها، ما الذي تغيّر، ولماذا كانت الحركة مفيدة أو خطيرة.</div>
          </section>

          <section className="moves-card">
            <div className="section-title"><strong>سجل النقلات</strong><span>{history.length} نقلة</span></div>
            <div className="move-list">
              {moves.map(row => (
                <div className="move-row" key={row.number}><span>{row.number}.</span><b>{row.white}</b><b>{row.black}</b></div>
              ))}
            </div>
          </section>

          <section className="fen-card"><span>حالة الرقعة</span><code>{fen}</code><button onClick={() => navigator.clipboard?.writeText(fen)}>نسخ وضعية المباراة</button></section>
        </aside>
      </div>
      <footer>النقلات تُفحص بمحرك شطرنج قبل اعتمادها، وتُحفظ المباراة على هذا الجهاز.</footer>
    </main>
  );
}