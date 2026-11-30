import { useCallback, useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";

const LESSON_START_FEN = "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
const OPENING_MOVES = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"];
function gameFromHistory(history) { const game = new Chess(); for (const san of history) game.move(san); return game; }
const PIECE_NAMES = { p: "الجندي", n: "الحصان", b: "الفيل", r: "القلعة", q: "الوزير", k: "الملك" };

function moveArabic(move) {
  const piece = PIECE_NAMES[move.piece] || "القطعة";
  return `حرّكت ${piece} من ${move.from} إلى ${move.to}${move.captured ? " وأخذت قطعة من الخصم" : ""}.`;
}

export default function App() {
  const [game, setGame] = useState(() => gameFromHistory(OPENING_MOVES));
  const [history, setHistory] = useState(OPENING_MOVES);
  const [orientation, setOrientation] = useState("white");
  const [status, setStatus] = useState("دورك الآن بالأبيض. المس قطعة بيضاء ثم اختر المربع المضيء.");
  const [lastMove, setLastMove] = useState(null);
  const [pending, setPending] = useState(null);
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

  const askCoach = useCallback(async (move, currentGame) => {
    setBusy(true);
    setStatus("تم تسجيل نقلتك. نجهّز شرحها...");
    const payload = {
      type: "chess.move",
      gameId: "lesson-current",
      fen: currentGame.fen(),
      pgn: currentGame.pgn(),
      move: { from: move.from, to: move.to, san: move.san, color: move.color, piece: move.piece, captured: move.captured || null },
      history: currentGame.history({ verbose: true }).map(m => ({ from: m.from, to: m.to, san: m.san, color: m.color, piece: m.piece })),
      learner: { language: "ar", level: "absolute-beginner", avoidCoordinateInput: true }
    };

    // ChatGPT MCP App host bridge: the host can listen for this event and reply with a coach message / black move.
    const bridge = window.parent !== window ? window.parent : window;
    bridge.postMessage({ source: "zeus-chess-tutor", ...payload }, "*");

    try {
      const response = await fetch("/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (response.ok) {
        const data = await response.json();
        if (data.explanation) setCoachReply(data.explanation);
        if (data.blackMove) {
          const next = gameFromHistory(currentGame.history());
          const black = next.move(data.blackMove);
          if (black) {
            setGame(next);
            setHistory(next.history());
            setLastMove({ from: black.from, to: black.to });
            setCoachReply(data.explanation || "لعبتُ حركة بالأسود. انظر كيف تغيّر موضع القطع.");
            setStatus("انتهى دوري. حان دورك بالأبيض.");
          }
        } else {
          setStatus("نقلتك محفوظة. بانتظار شرح المدرّب وحركة الأسود من ChatGPT.");
        }
      } else {
        setStatus("نقلتك محفوظة على الرقعة. لم يتم توصيل المدرّب بعد؛ يمكنك متابعة اللعب محلياً.");
      }
    } catch {
      setStatus("نقلتك محفوظة على الرقعة. اتصال المدرّب غير مفعّل حالياً.");
    } finally {
      setBusy(false);
    }
  }, []);

  const onPieceDrop = useCallback(({ sourceSquare, targetSquare }) => {
    if (!targetSquare || game.isGameOver() || game.turn() !== "w" || busy) return false;
    const next = gameFromHistory(history);
    let move;
    try {
      move = next.move({ from: sourceSquare, to: targetSquare, promotion: "q" });
    } catch {
      setStatus("هذه الحركة غير قانونية. جرّب مربعاً آخر.");
      return false;
    }
    if (!move) {
      setStatus("لا يمكن نقل هذه القطعة إلى ذلك المربع. جرّب أحد المربعات المسموح بها.");
      return false;
    }
    setGame(next);
    setHistory(next.history());
    setLastMove({ from: move.from, to: move.to });
    setPending(move);
    setStatus(moveArabic(move));
    askCoach(move, next);
    return true;
  }, [game, history, busy, askCoach]);

  const reset = () => {
    const next = gameFromHistory(OPENING_MOVES);
    setGame(next);
    setHistory(OPENING_MOVES);
    setLastMove(null);
    setPending(null);
    setCoachReply("أعدنا وضعية الدرس إلى بداية النقلة الرابعة. أنت تلعب بالأبيض.");
    setStatus("دورك الآن بالأبيض.");
  };

  const undo = () => {
    if (history.length <= OPENING_MOVES.length) return;
    const nextHistory = history.slice(0, -1);
    const next = gameFromHistory(nextHistory);
    setGame(next);
    setHistory(nextHistory);
    setLastMove(null);
    setPending(null);
    setStatus("تراجعت عن آخر نقلة.");
  };

  const onHostMessage = useCallback((event) => {
    if (event.data?.source !== "zeus-chess-tutor-host") return;
    const { explanation, blackMove } = event.data;
    if (explanation) setCoachReply(explanation);
    if (blackMove) {
      const next = gameFromHistory(history);
      try {
        const played = next.move(blackMove);
        if (played && played.color === "b") {
          setGame(next);
          setHistory(next.history());
          setLastMove({ from: played.from, to: played.to });
          setStatus("لعب الأسود. دورك الآن بالأبيض.");
        }
      } catch { setStatus("وصل رد المدرّب، لكن حركة الأسود غير قانونية ولم تُطبّق."); }
    }
  }, [history]);

  useEffect(() => {
    window.addEventListener("message", onHostMessage);
    return () => window.removeEventListener("message", onHostMessage);
  }, [onHostMessage]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark">♞</div>
        <div><div className="eyebrow">ZEUS LEARNING LAB</div><h1>مدرّب الشطرنج</h1></div>
        <span className="live-pill"><i /> درس مباشر</span>
      </header>

      <section className="intro">
        <div><span className="eyebrow">المباراة التعليمية</span><h2>تعلّم بالنظر واللعب</h2><p>لا تحتاج إلى حفظ الحروف أو الأرقام. المس القطعة واسحبها إلى المربع الذي تريده.</p></div>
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
              allowDragging: !busy && game.turn() === "w" && !game.isGameOver(),
              animationDuration: 180,
              boardStyle: { borderRadius: "12px", overflow: "hidden" },
              darkSquareStyle: { backgroundColor: "#71836f" },
              lightSquareStyle: { backgroundColor: "#e8dcc6" },
              squareStyles: lastMove ? {
                [lastMove.from]: { backgroundColor: "rgba(235, 190, 76, .48)" },
                [lastMove.to]: { backgroundColor: "rgba(235, 190, 76, .62)" }
              } : {}
            }} />
          </div>
          <div className="status-line"><span className="status-dot" />{busy ? "جارٍ إرسال النقلة..." : status}</div>
          <div className="board-actions"><button onClick={undo} disabled={history.length <= OPENING_MOVES.length}>تراجع عن نقلة</button><button onClick={reset}>إعادة وضعية الدرس</button></div>
        </section>

        <aside className="lesson-column">
          <section className="coach-card">
            <div className="card-title"><span className="coach-avatar">✦</span><div><strong>شرح المدرّب</strong><small>مبسّط للمبتدئين</small></div><span className="connection-dot" /></div>
            <p className="coach-text">{coachReply}</p>
            <div className="coach-note">سأشرح اسم القطعة، أين ذهبت، ما الذي تغيّر، ولماذا كانت الحركة مفيدة.</div>
          </section>

          <section className="moves-card">
            <div className="section-title"><strong>سجل النقلات</strong><span>{history.length} حركة</span></div>
            <div className="move-list">
              {moves.map(row => (
                <div className="move-row" key={row.number}><span>{row.number}.</span><b>{row.white}</b><b>{row.black}</b></div>
              ))}
            </div>
          </section>

          <section className="fen-card"><span>حالة الرقعة</span><code>{fen}</code><button onClick={() => navigator.clipboard?.writeText(fen)}>نسخ وضعية المباراة</button></section>
        </aside>
      </div>
      <footer>كل نقلة تُفحص محلياً قبل اعتمادها. لا تُرسل مفاتيحك أو بياناتك الخاصة من الرقعة.</footer>
    </main>
  );
}