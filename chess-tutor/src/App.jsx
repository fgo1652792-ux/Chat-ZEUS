import { useEffect, useMemo, useRef, useState } from "react";
import { StockfishEngine } from "./engine/stockfish.js";
import { defaultBase, discoverModels, streamChat } from "./ai/providers.js";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import {
  Activity, ArrowDownLeft, ArrowLeft, ArrowRight, Bell, Bot, BrainCircuit, ChartNoAxesCombined,
  Check, ChevronDown, CircleHelp, Clock3, Crown, Download, Flame, Gamepad2, Gauge, Globe2,
  GraduationCap, History, Home, Layers3, Menu, MessageCircle, Moon, MoreHorizontal, Palette,
  Play, Puzzle, Search, Settings, Shield, Sparkles, Swords, Trophy, Users, WandSparkles,
  Wifi, WifiOff, X, Zap
} from "lucide-react";

const STORE = "zeus-chess-platform-v1";
const DEFAULT_THEME = { bg:"#050505", panel:"#101010", glass:"#ffffff", text:"#f7f7f7", muted:"#929292", accent:"#d8d8d8", boardLight:"#e7e2d8", boardDark:"#77766f" };
const NAV = [
  { id:"home", label:"الرئيسية", icon:Home, group:"main" },
  { id:"play", label:"العب الشطرنج", icon:Gamepad2, group:"main" },
  { id:"online", label:"اللعب أونلاين", icon:Globe2, group:"main" },
  { id:"puzzles", label:"الألغاز", icon:Puzzle, group:"learn" },
  { id:"learn", label:"التعلّم", icon:GraduationCap, group:"learn" },
  { id:"analysis", label:"تحليل المباريات", icon:ChartNoAxesCombined, group:"learn" },
  { id:"ai", label:"مركز الذكاء الاصطناعي", icon:BrainCircuit, group:"tools" },
  { id:"community", label:"المجتمع والبطولات", icon:Users, group:"tools" },
  { id:"settings", label:"الإعدادات والمظهر", icon:Settings, group:"system" }
];
const PROVIDERS = ["OpenAI","Google Gemini","Anthropic Claude","OpenRouter","DeepSeek","Groq","Mistral","Together AI","Fireworks AI","Cerebras","Cloudflare Workers AI","NVIDIA NIM","Ollama","vLLM","Custom OpenAI-compatible"];
const MODELS = {
  "OpenAI":["اكتشاف النماذج من API","gpt-4.1-mini","gpt-4o-mini"],
  "Google Gemini":["اكتشاف النماذج من API","gemini-2.5-flash"],
  "Anthropic Claude":["اكتشاف النماذج من API","claude-3-5-haiku"],
  "OpenRouter":["اكتشاف النماذج من API","النماذج المجانية المتاحة"],
  "DeepSeek":["اكتشاف النماذج من API","deepseek-chat"],
  "Groq":["اكتشاف النماذج من API","نماذج مجانية متاحة"],
  "Mistral":["اكتشاف النماذج من API"],
  "Together AI":["اكتشاف النماذج من API"],
  "Fireworks AI":["اكتشاف النماذج من API"],
  "Cerebras":["اكتشاف النماذج من API"],
  "Cloudflare Workers AI":["اكتشاف النماذج من API"],
  "NVIDIA NIM":["اكتشاف النماذج من API"],
  "Ollama":["اكتشاف النماذج من الخادم المحلي"],
  "vLLM":["اكتشاف النماذج من الخادم"],
  "Custom OpenAI-compatible":["أدخل اسم النموذج"]
};
function readStore() {
  try { return JSON.parse(localStorage.getItem(STORE) || "{}"); } catch { return {}; }
}
function IconButton({ icon:Icon, label, onClick, className="" }) {
  return <button className={"icon-button "+className} aria-label={label} title={label} onClick={onClick}><Icon size={18}/></button>;
}
function GlassCard({ children, className="" }) { return <section className={"glass-card "+className}>{children}</section>; }
function Stat({ icon:Icon, label, value, note }) {
  return <div className="stat-card"><span className="stat-icon"><Icon size={17}/></span><div><small>{label}</small><strong>{value}</strong><em>{note}</em></div></div>;
}
function App() {
  const saved = useMemo(readStore, []);
  const [page,setPage] = useState("home");
  const [mobileMenu,setMobileMenu] = useState(false);
  const [theme,setTheme] = useState({...DEFAULT_THEME,...saved.theme});
  const [preset,setPreset] = useState(saved.preset || "obsidian");
  const [game,setGame] = useState(() => { try { return saved.pgn ? (()=>{const g=new Chess();g.loadPgn(saved.pgn);return g;})() : new Chess(); } catch { return new Chess(); } });
  const [gameMode,setGameMode] = useState(saved.gameMode || "computer");
  const [orientation,setOrientation] = useState("white");
  const [selectedTime,setSelectedTime] = useState("10+0");
  const [clockWhite,setClockWhite] = useState(600);
  const [clockBlack,setClockBlack] = useState(600);
  const [clockRunning,setClockRunning] = useState(false);
  const [status,setStatus] = useState("ابدأ مباراة جديدة، أو اختر قطعة على الرقعة للعب.");
  const [lastMove,setLastMove] = useState(null);
  const [engineInfo,setEngineInfo] = useState(null);
  const [engineThinking,setEngineThinking] = useState(false);
  const [engineLevel,setEngineLevel] = useState(saved.engineLevel || 1500);
  const [analysisBusy,setAnalysisBusy] = useState(false);
  const [analysisResult,setAnalysisResult] = useState(null);
  const engineRef = useRef(null);
  const searchToken = useRef(0);
  const [aiProvider,setAiProvider] = useState(saved.aiProvider || "OpenAI");
  const [aiModel,setAiModel] = useState(saved.aiModel || "gpt-4.1-mini");
  const [apiBase,setApiBase] = useState(saved.apiBase || "");
  const [apiKey,setApiKey] = useState(saved.apiKey || "");
  const [customModel,setCustomModel] = useState(saved.customModel || "");
  const [aiMessages,setAiMessages] = useState([{role:"assistant",text:"مرحباً! أستطيع شرح وضعية الرقعة، تحليل النقلات، ومساعدتك على فهم خطط اللعب. ابدأ مباراة أو اسألني عن الشطرنج."}]);
  const [aiInput,setAiInput] = useState("");
  const [aiBusy,setAiBusy] = useState(false);
  const [modelLoading,setModelLoading] = useState(false);
  const [availableModels,setAvailableModels] = useState([]);
  const [persistApiKey,setPersistApiKey] = useState(saved.persistApiKey || false);
  const [boardLight,setBoardLight] = useState(theme.boardLight);
  const [boardDark,setBoardDark] = useState(theme.boardDark);

  useEffect(() => {
    document.documentElement.style.setProperty("--app-bg",theme.bg);
    document.documentElement.style.setProperty("--panel",theme.panel);
    document.documentElement.style.setProperty("--text",theme.text);
    document.documentElement.style.setProperty("--muted",theme.muted);
    document.documentElement.style.setProperty("--accent",theme.accent);
    document.documentElement.style.setProperty("--glass",theme.glass);
    document.documentElement.style.setProperty("--board-light",boardLight);
    document.documentElement.style.setProperty("--board-dark",boardDark);
    localStorage.setItem(STORE,JSON.stringify({theme,preset,gameMode, pgn:game.pgn(),aiProvider,aiModel,apiBase,apiKey:persistApiKey?apiKey:"",persistApiKey,customModel,engineLevel}));
  },[theme,preset,gameMode,game,aiProvider,aiModel,apiBase,apiKey,customModel,engineLevel,persistApiKey,boardLight,boardDark]);

  useEffect(() => () => { searchToken.current += 1; engineRef.current?.dispose(); engineRef.current = null; }, []);

  useEffect(() => {
    if (!clockRunning || game.isGameOver()) return;
    const timer = window.setInterval(() => {
      if (game.turn()==="w") setClockWhite(v=>Math.max(0,v-1));
      else setClockBlack(v=>Math.max(0,v-1));
    },1000);
    return () => window.clearInterval(timer);
  },[clockRunning,game]);

  const moveRows = useMemo(() => {
    const h=game.history();
    const rows=[];
    for(let i=0;i<h.length;i+=2) rows.push({n:Math.floor(i/2)+1,w:h[i],b:h[i+1]||""});
    return rows;
  },[game]);

  function newGame(mode=gameMode) {
    searchToken.current += 1; setEngineThinking(false); setEngineInfo(null);
    setGame(new Chess()); setGameMode(mode); setOrientation("white"); setLastMove(null);
    const [base,inc]=selectedTime.split("+").map(Number);
    setClockWhite(base*60); setClockBlack(base*60); setClockRunning(selectedTime!=="∞");
    setStatus(mode==="local"?"مباراة محلية: الأبيض يبدأ. مرّر الجهاز للاعب الأسود بعد نقلتك.":mode==="computer"?"مباراة جديدة ضد الحاسوب. الأبيض يبدأ.":"مباراة تدريبية جديدة. الأبيض يبدأ.");
    setPage("play");
  }
  function getStockfish() {
    if (!engineRef.current) engineRef.current = new StockfishEngine();
    return engineRef.current;
  }
  function playMove(from,to) {
    if(game.isGameOver()) return false;
    if(gameMode==="computer" && game.turn()==="b") return false;
    const next=new Chess(game.fen());
    let move=null;
    try { move=next.move({from,to,promotion:"q"}); } catch { move=null; }
    if(!move) return false;
    setLastMove({from:move.from,to:move.to}); setGame(next);
    setStatus(move.san+(next.isCheckmate()?" — كش مات!":next.isCheck()?" — كش!":""));
    setClockRunning(true);
    if(gameMode==="computer" && !next.isGameOver()) {
      const token = ++searchToken.current;
      setEngineThinking(true);
      setStatus("Stockfish 19 يفكر في أفضل رد...");
      window.setTimeout(async()=>{
        if (token !== searchToken.current) return;
        try {
          const engine = getStockfish();
          const replyMove = await engine.bestMove(next.fen(), {
            elo: engineLevel,
            movetime: 550,
            onInfo: (info) => setEngineInfo({
              ...info,
              score: typeof info.score === "number" ? -info.score : info.score
            })
          });
          if (token !== searchToken.current) return;
          if (!replyMove) throw new Error("لم يُرجع المحرك نقلة صالحة.");
          const reply = new Chess(next.fen());
          const played = reply.move(replyMove);
          if (!played) throw new Error("أعاد المحرك نقلة غير قانونية وتم رفضها.");
          setLastMove({from:played.from,to:played.to});
          setGame(reply);
          setEngineThinking(false);
          setStatus(reply.isGameOver()?"انتهت المباراة.":reply.isCheck()?"Stockfish أعطى كش. دورك الآن.":"نقلة Stockfish: "+played.san+". دورك الآن.");
        } catch (error) {
          if (token !== searchToken.current) return;
          setEngineThinking(false);
          setStatus("تعذّر تشغيل Stockfish: "+(error?.message || "خطأ غير معروف"));
        }
      },120);
    }
    return true;
  }
  function undoMove() {
    const next=new Chess(game.fen()); next.undo();
    if(gameMode==="computer" && next.turn()==="b") next.undo();
    setGame(next); setLastMove(null); setStatus("تراجعت عن آخر نقلة.");
  }
  async function sendCoach() {
    const q=aiInput.trim(); if(!q||aiBusy) return;
    setAiInput("");
    const system="أنت مدرب شطرنج محترف وصبور، تشرح بالعربية الواضحة لمتعلم مبتدئ. اشرح النقلات والخطط دون افتراض معرفة المصطلحات. سياق المباراة الحالي: FEN="+game.fen()+"؛ PGN="+(game.pgn()||"لا توجد نقلات بعد")+". إذا لم تكن متأكداً من أفضل نقلة فقل ذلك ولا تخترع تحليلاً. ميّز بين تقييم المحرك ورأيك التعليمي.";
    const nextMessages=[...aiMessages,{role:"user",content:q+"\\n\\nاشرح لي بالاستناد إلى وضعية المباراة وسجلها الحالي."}];
    setAiMessages(m=>[...m,{role:"user",text:q},{role:"assistant",text:""}]);
    setAiBusy(true);
    try {
      if(!apiKey) throw new Error("أضف مفتاح المزود في مركز الذكاء الاصطناعي أولاً.");
      await streamChat({
        provider:aiProvider,baseUrl:apiBase||defaultBase(aiProvider),key:apiKey,
        model:aiModel||customModel,
        messages:[{role:"system",content:system},...nextMessages],
        onToken:(token)=>setAiMessages(m=>m.map((item,i)=>i===m.length-1?{...item,text:item.text+token}:item))
      });
    } catch(error) {
      setAiMessages(m=>m.map((item,i)=>i===m.length-1?{...item,text:"تعذّر إكمال الرد: "+(error?.message||"خطأ اتصال")+"\\nتحقق من عنوان المزود والمفتاح ودعم المتصفح للاتصال المباشر."}:item));
    } finally { setAiBusy(false); }
  }
  async function loadModels() {
    setModelLoading(true);
    try {
      const models=await discoverModels({provider:aiProvider,baseUrl:apiBase||defaultBase(aiProvider),key:apiKey});
      setAvailableModels(models);
      if(models.length&&!models.includes(aiModel)) setAiModel(models[0]);
      setStatus("تم العثور على "+models.length+" نموذجاً من "+aiProvider+".");
    } catch(error) { setStatus("تعذّر اكتشاف النماذج: "+(error?.message||"خطأ اتصال")); }
    finally { setModelLoading(false); }
  }
  function applyPreset(value) {
    setPreset(value);
    const themes={
      obsidian:{...DEFAULT_THEME},
      graphite:{...DEFAULT_THEME,bg:"#111318",panel:"#1b1e25",accent:"#aebbd0",muted:"#9ca4b2"},
      emerald:{...DEFAULT_THEME,bg:"#06100d",panel:"#102019",accent:"#b2dfc8",muted:"#8fa99a"},
      midnight:{...DEFAULT_THEME,bg:"#090b18",panel:"#14182b",accent:"#c5c8ff",muted:"#9a9bb9"},
      ivory:{...DEFAULT_THEME,bg:"#e9e7e1",panel:"#ffffff",text:"#171717",muted:"#696969",accent:"#242424",glass:"#000000"}
    };
    setTheme(themes[value]||themes.obsidian);
  }
  function updateColor(key,value) { setTheme(t=>({...t,[key]:value})); setPreset("custom"); }
  function formatClock(sec) { return Math.floor(sec/60).toString().padStart(2,"0")+":"+Math.floor(sec%60).toString().padStart(2,"0"); }
  const currentNav=NAV.find(n=>n.id===page);
  const squareStyles=lastMove?{[lastMove.from]:{backgroundColor:"rgba(255,255,255,.16)"},[lastMove.to]:{backgroundColor:"rgba(255,255,255,.28)"}}:{};

  function renderBoard() {
    return <div className="board-frame">
      <div className="eval-rail"><span>{engineInfo?.score===null||engineInfo?.score===undefined?"—":typeof engineInfo.score==="number"?(engineInfo.score>0?"+":"")+engineInfo.score.toFixed(1):engineInfo.score}</span><div className="eval-track"><i/></div></div>
      <div className="board-area">
        <div className="player-row"><div className="player-avatar"><Bot size={18}/></div><div className="player-meta"><b>{gameMode==="local"?"الأسود":gameMode==="computer"?"Stockfish 19":"أنت"}</b><small>{gameMode==="computer"?(engineThinking?"يفكر الآن":"محرك محلي · دون إنترنت"):"اللاعب الأسود"}</small></div><strong className="clock">{formatClock(clockBlack)}</strong></div>
        <div className="chessboard-wrap"><Chessboard options={{position:game.fen(),boardOrientation:orientation,onPieceDrop:({sourceSquare,targetSquare})=>playMove(sourceSquare,targetSquare),allowDragging:!game.isGameOver()&&(gameMode!=="computer"||game.turn()==="w"),animationDuration:180,boardStyle:{borderRadius:"9px",overflow:"hidden"},darkSquareStyle:{backgroundColor:boardDark},lightSquareStyle:{backgroundColor:boardLight},squareStyles}}/></div>
        <div className="player-row"><div className="player-avatar self"><Crown size={18}/></div><div className="player-meta"><b>أنت</b><small>الأبيض · 1200</small></div><strong className="clock">{formatClock(clockWhite)}</strong></div>
      </div>
    </div>;
  }

  function renderHome() {
    return <div className="page-content home-page">
      <div className="hero-panel">
        <div className="hero-copy"><span className="eyebrow"><Sparkles size={13}/> منصة الشطرنج الخاصة بك</span><h1>فكّر بذكاء.<br/><span>العب بثقة.</span></h1><p>من أول نقلة إلى التحليل العميق، كل ما تحتاجه لتعيش تجربة الشطرنج في مكان واحد.</p><div className="hero-actions"><button className="primary-button" onClick={()=>newGame("computer")}><Play size={17} fill="currentColor"/> ابدأ اللعب</button><button className="secondary-button" onClick={()=>setPage("analysis")}><ChartNoAxesCombined size={17}/> حلّل مباراة</button></div></div>
        <div className="hero-art"><div className="orb orb-one"/><div className="orb orb-two"/><div className="hero-queen">♛</div><div className="hero-caption"><span className="pulse-dot"/> ZEUS CHESS · PLAY YOUR WAY</div></div>
      </div>
      <div className="section-heading"><div><span className="eyebrow">اختر تجربتك</span><h2>ماذا تريد أن تفعل اليوم؟</h2></div><button className="text-button" onClick={()=>setPage("play")}>كل أنماط اللعب <ArrowLeft size={15}/></button></div>
      <div className="mode-grid">
        <button className="mode-card mode-featured" onClick={()=>newGame("computer")}><span className="mode-icon"><Bot/></span><b>العب ضد الذكاء الاصطناعي</b><small>واجه خصماً بمستوى يناسبك</small><ArrowLeft className="mode-arrow"/></button>
        <button className="mode-card" onClick={()=>newGame("local")}><span className="mode-icon"><Users/></span><b>لاعبان على جهاز واحد</b><small>تحدّ صديقاً بجانبك</small><ArrowLeft className="mode-arrow"/></button>
        <button className="mode-card" onClick={()=>setPage("online")}><span className="mode-icon"><Globe2/></span><b>العب عبر الإنترنت</b><small>غرف خاصة ومنافسون</small><ArrowLeft className="mode-arrow"/></button>
        <button className="mode-card" onClick={()=>setPage("puzzles")}><span className="mode-icon"><Puzzle/></span><b>تدرّب على الألغاز</b><small>طوّر رؤيتك التكتيكية</small><ArrowLeft className="mode-arrow"/></button>
      </div>
      <div className="dashboard-grid">
        <GlassCard className="continue-card"><div className="section-heading compact"><div><span className="eyebrow">تابع رحلتك</span><h3>تدريبك الأخير</h3></div><History size={18}/></div><div className="continue-row"><div className="mini-board">♜♞♝♛<br/>♟♟♟♟<br/>♙♙♙♙<br/>♖♘♗♕</div><div><b>أساسيات الافتتاح</b><small>تعلم السيطرة على الوسط وتطوير القطع</small><span className="progress"><i/></span><em>الدرس 1 من 8</em></div><button className="round-arrow" onClick={()=>setPage("learn")}><ArrowLeft size={17}/></button></div></GlassCard>
        <GlassCard className="daily-card"><div className="section-heading compact"><div><span className="eyebrow">تحدي اليوم</span><h3>لغز تكتيكي</h3></div><Flame size={18}/></div><div className="daily-body"><div className="daily-number">01</div><div><b>اكتشف النقلة الرابحة</b><small>اختبر قدرتك على رؤية التهديدات</small></div><button className="secondary-button small" onClick={()=>setPage("puzzles")}>ابدأ <ArrowLeft size={14}/></button></div></GlassCard>
      </div>
      <div className="section-heading"><div><span className="eyebrow">أدواتك الذكية</span><h2>أكثر من مجرد رقعة</h2></div></div>
      <div className="tool-grid">
        <button onClick={()=>setPage("analysis")}><ChartNoAxesCombined/><b>تحليل احترافي</b><small>راجع كل نقلة وافهم أخطاءك</small></button>
        <button onClick={()=>setPage("ai")}><BrainCircuit/><b>مدرب الذكاء الاصطناعي</b><small>اختر النموذج الذي تفضله</small></button>
        <button onClick={()=>setPage("learn")}><GraduationCap/><b>أكاديمية الشطرنج</b><small>تعلم خطوة بخطوة</small></button>
        <button onClick={()=>setPage("settings")}><Palette/><b>مظهر حسب ذوقك</b><small>خصص كل لون وتفصيل</small></button>
      </div>
    </div>;
  }

  function renderPlay() {
    return <div className="page-content play-page">
      <div className="page-title-row"><div><span className="eyebrow">ساحة اللعب</span><h1>العب الشطرنج</h1><p>اختر خصمك وتحكم في كل تفاصيل المباراة.</p></div><div className="online-indicator"><span className="pulse-dot"/> جاهز للعب</div></div>
      <div className="play-layout"><GlassCard className="board-card"><div className="board-toolbar"><div><b>{gameMode==="computer"?"ضد الذكاء الاصطناعي":gameMode==="local"?"لاعبان محلياً":"مباراة تدريبية"}</b><small>{game.isGameOver()?"انتهت المباراة":status}</small></div><div className="toolbar-actions"><IconButton icon={ArrowDownLeft} label="تدوير الرقعة" onClick={()=>setOrientation(v=>v==="white"?"black":"white")}/><IconButton icon={MoreHorizontal} label="خيارات المباراة" onClick={()=>setStatus("خيارات المباراة: تراجع، إعادة، أو تصدير PGN.")}/></div></div>{renderBoard()}<div className="board-controls"><button onClick={undoMove} disabled={game.history().length===0}><History size={16}/> تراجع</button><button onClick={()=>{navigator.clipboard?.writeText(game.pgn());setStatus("تم نسخ سجل المباراة بصيغة PGN.");}}><Download size={16}/> تصدير PGN</button><button onClick={()=>newGame(gameMode)}><Zap size={16}/> مباراة جديدة</button></div></GlassCard>
      <div className="play-side"><GlassCard><div className="section-heading compact"><div><span className="eyebrow">إعداد المباراة</span><h3>خصمك ووقتك</h3></div><Settings size={17}/></div><div className="mode-switch"><button className={gameMode==="computer"?"active":""} onClick={()=>newGame("computer")}><Bot size={15}/> حاسوب</button><button className={gameMode==="local"?"active":""} onClick={()=>newGame("local")}><Users size={15}/> محلي</button></div><label className="field-label">مستوى Stockfish</label><select className="dark-input" value={engineLevel} onChange={e=>setEngineLevel(Number(e.target.value))}><option value="1320">مبتدئ · 1320</option><option value="1500">سهل · 1500</option><option value="1800">متوسط · 1800</option><option value="2100">متقدم · 2100</option><option value="2400">قوي · 2400</option><option value="2800">قريب من القوة الكاملة · 2800</option></select><label className="field-label">وقت المباراة</label><div className="time-options">{["1+0","3+2","5+0","10+0","15+10","∞"].map(t=><button key={t} className={selectedTime===t?"selected":""} onClick={()=>setSelectedTime(t)}>{t}</button>)}</div><label className="field-label">لون قطعك</label><div className="color-options"><button onClick={()=>setOrientation("white")} className={orientation==="white"?"selected":""}>♔ الأبيض</button><button onClick={()=>setOrientation("black")} className={orientation==="black"?"selected":""}>♚ الأسود</button></div><button className="primary-button full" onClick={()=>newGame(gameMode)}><Play size={16}/> بدء مباراة جديدة</button></GlassCard>
      <GlassCard><div className="section-heading compact"><div><span className="eyebrow">سجل المباراة</span><h3>النقلات</h3></div><span className="move-count">{game.history().length}</span></div><div className="move-table">{moveRows.length?moveRows.map(r=><div key={r.n}><span>{r.n}.</span><b>{r.w}</b><b>{r.b}</b></div>):<p>لم تبدأ أي نقلة بعد.</p>}</div></GlassCard>
      <GlassCard className="hint-card"><Sparkles size={17}/><div><b>تلميح</b><small>يعمل Stockfish 19 محلياً بخيط واحد وذاكرة محدودة للحفاظ على سلاسة الأجهزة اللوحية. عمق البحث والتقييم يظهران أثناء التفكير.</small></div></GlassCard></div></div>
    </div>;
  }

  function renderAI() {
    return <div className="page-content"><div className="page-title-row"><div><span className="eyebrow">AI CONTROL CENTER</span><h1>مركز الذكاء الاصطناعي</h1><p>أدر مزوديك ونماذجك واجعل مدربك يفهم سياق المباراة.</p></div><span className="status-chip"><span className="pulse-dot"/> إعداد محلي</span></div>
      <div className="ai-layout"><GlassCard className="provider-list"><div className="section-heading compact"><div><span className="eyebrow">PROVIDERS</span><h3>المزودون</h3></div><Layers3 size={18}/></div>{PROVIDERS.map((p,i)=><button key={p} className={"provider-row "+(aiProvider===p?"active":"")} onClick={()=>{setAiProvider(p);setAiModel((MODELS[p]||[])[1]||"");setApiBase(defaultBase(p));setAvailableModels([]);}}><span className="provider-mark">{p==="OpenAI"?"◎":p==="Google Gemini"?"✦":p==="Anthropic Claude"?"A":p==="OpenRouter"?"◈":p==="DeepSeek"?"深":p==="Ollama"?"◉":"✧"}</span><b>{p}</b>{aiProvider===p&&<Check size={15}/>}</button>)}</GlassCard>
      <GlassCard className="provider-config"><div className="section-heading compact"><div><span className="eyebrow">CONNECTION</span><h3>إعداد {aiProvider}</h3></div><span className="provider-status">غير مختبر</span></div><label className="field-label">عنوان API الأساسي (Base URL)</label><input className="dark-input" value={apiBase} onChange={e=>setApiBase(e.target.value)} placeholder={aiProvider==="OpenAI"?"https://api.openai.com/v1":"https://your-provider.example/v1"}/><label className="field-label">مفتاح API</label><input className="dark-input" type="password" value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder="أدخل مفتاح المزود"/><label className="field-label">النموذج</label><div className="model-row"><select className="dark-input" value={aiModel} onChange={e=>setAiModel(e.target.value)}>{(availableModels.length?availableModels:MODELS[aiProvider]||[]).map(m=><option key={m} value={m}>{m}</option>)}</select><button className="secondary-button small" onClick={loadModels} disabled={modelLoading||!apiKey}>{modelLoading?"جارٍ البحث...":"اكتشاف النماذج"}</button></div>{aiProvider==="Custom OpenAI-compatible"&&<><label className="field-label">اسم النموذج المخصص</label><input className="dark-input" value={customModel} onChange={e=>setCustomModel(e.target.value)} placeholder="model-name"/></>}<label className="setting-row api-persist"><div><b>حفظ المفتاح على هذا الجهاز</b><small>اتركه مغلقاً لاستخدام المفتاح لهذه الجلسة فقط.</small></div><input type="checkbox" checked={persistApiKey} onChange={e=>setPersistApiKey(e.target.checked)}/></label><div className="provider-actions"><button className="secondary-button" onClick={()=>setStatus("تم حفظ إعدادات المزود على هذا الجهاز.")}>حفظ الإعدادات</button><button className="primary-button" onClick={loadModels} disabled={modelLoading||!apiKey}><Zap size={15}/> {modelLoading?"جارٍ الاختبار...":"اختبار واكتشاف النماذج"}</button></div><div className="info-strip"><Shield size={16}/><span>الإعدادات محفوظة محلياً في هذا المتصفح. لا ترسل مفاتيحك إلى أي جهة أخرى.</span></div></GlassCard></div>
      <GlassCard className="coach-preview"><div className="section-heading compact"><div><span className="eyebrow">CHESS COACH</span><h3>مدربك الذكي</h3></div><BrainCircuit size={19}/></div><div className="chat-messages">{aiMessages.map((m,i)=><div key={i} className={"chat-bubble "+m.role}>{m.text}</div>)}</div><div className="chat-compose"><input value={aiInput} onChange={e=>setAiInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendCoach()} placeholder="اسأل عن وضعية الرقعة أو أي فكرة شطرنجية..."/><button onClick={sendCoach} disabled={aiBusy||!aiInput.trim()}><ArrowLeft size={17}/></button></div></GlassCard>
    </div>;
  }

  async function analyzeCurrentPosition() {
    if (analysisBusy) return;
    setAnalysisBusy(true);
    setAnalysisResult(null);
    try {
      const engine=getStockfish();
      const result=await engine.bestMove(game.fen(),{
        elo:2800,movetime:1800,
        onInfo:(info)=>setEngineInfo({...info,score:typeof info.score==="number"?(game.turn()==="w"?info.score:-info.score):info.score})
      });
      if(!result) throw new Error("لا توجد نقلة قانونية في هذه الوضعية.");
      const probe=new Chess(game.fen());
      const move=probe.move(result);
      setAnalysisResult({uci:result.uci,san:move?.san||result.uci,fen:game.fen()});
    } catch(error) {
      setStatus("تعذّر التحليل: "+(error?.message||"خطأ غير معروف"));
    } finally { setAnalysisBusy(false); }
  }
  function renderAnalysis() {
    return <div className="page-content">
      <div className="page-title-row"><div><span className="eyebrow">STOCKFISH ANALYSIS</span><h1>تحليل الوضعية</h1><p>حلّل وضعية المباراة الحالية محلياً باستخدام Stockfish 19.</p></div><span className="status-chip"><span className="pulse-dot"/> يعمل على جهازك</span></div>
      <div className="analysis-layout"><GlassCard className="analysis-board"><div className="section-heading compact"><div><span className="eyebrow">CURRENT POSITION</span><h3>الرقعة الحالية</h3></div><span className="move-count">{game.history().length} نقلة</span></div><div className="chessboard-wrap"><Chessboard options={{position:game.fen(),boardOrientation:orientation,arePiecesDraggable:false,boardStyle:{borderRadius:"10px",overflow:"hidden"},darkSquareStyle:{backgroundColor:boardDark},lightSquareStyle:{backgroundColor:boardLight}}}/></div><button className="primary-button full" onClick={analyzeCurrentPosition} disabled={analysisBusy}><Activity size={16}/>{analysisBusy?"جارٍ تحليل الوضعية...":"حلّل باستخدام Stockfish"}</button></GlassCard>
      <div className="analysis-side"><GlassCard><div className="section-heading compact"><div><span className="eyebrow">ENGINE EVALUATION</span><h3>تقييم المحرك</h3></div><Gauge size={18}/></div><div className="analysis-score">{engineInfo?.score===null||engineInfo?.score===undefined?"—":typeof engineInfo.score==="number"?(engineInfo.score>0?"+":"")+engineInfo.score.toFixed(2):engineInfo.score}</div><div className="analysis-meta"><span>عمق البحث: {engineInfo?.depth||"—"}</span><span>المحرك: Stockfish 19</span></div></GlassCard><GlassCard><div className="section-heading compact"><div><span className="eyebrow">BEST MOVE</span><h3>أفضل نقلة</h3></div><Sparkles size={18}/></div>{analysisResult?<div className="best-move"><b>{analysisResult.san}</b><small>{analysisResult.uci}</small><p>هذه أفضل نقلة وجدها المحرك في زمن التحليل المحدد.</p></div>:<p className="empty-analysis">ابدأ التحليل ليظهر اقتراح المحرك هنا.</p>}</GlassCard><GlassCard><div className="section-heading compact"><div><span className="eyebrow">GAME RECORD</span><h3>سجل النقلات</h3></div></div><div className="move-table">{moveRows.length?moveRows.map(r=><div key={r.n}><span>{r.n}.</span><b>{r.w}</b><b>{r.b}</b></div>):<p>لا توجد نقلات بعد.</p>}</div></GlassCard></div></div>
    </div>;
  }

  function renderSettings() {
    const colors=[["bg","الخلفية الرئيسية"],["panel","أسطح البطاقات"],["text","النصوص"],["muted","النصوص الثانوية"],["accent","لون التمييز"],["boardLight","مربعات الرقعة الفاتحة"],["boardDark","مربعات الرقعة الداكنة"]];
    return <div className="page-content"><div className="page-title-row"><div><span className="eyebrow">PERSONALIZATION</span><h1>الإعدادات والمظهر</h1><p>اصنع مظهرك الخاص، وعدّل ألوان كل جزء من Zeus Chess.</p></div><Palette size={25}/></div><div className="settings-layout"><GlassCard><div className="section-heading compact"><div><span className="eyebrow">THEME PRESETS</span><h3>الثيمات الجاهزة</h3></div></div><div className="preset-grid">{[["obsidian","Obsidian","#050505"],["graphite","Graphite","#111318"],["emerald","Emerald","#06100d"],["midnight","Midnight","#090b18"],["ivory","Ivory","#e9e7e1"]].map(([id,name,color])=><button key={id} className={preset===id?"selected":""} onClick={()=>{applyPreset(id);setBoardLight(id==="ivory"?"#f2eee4":"#e7e2d8");setBoardDark(id==="emerald"?"#315c49":"#77766f");}}><i style={{background:color}}/><b>{name}</b>{preset===id&&<Check size={14}/>}</button>)}</div></GlassCard><GlassCard><div className="section-heading compact"><div><span className="eyebrow">CUSTOM COLORS</span><h3>تخصيص الألوان</h3></div><button className="text-button" onClick={()=>applyPreset("obsidian")}>إعادة الافتراضي</button></div><div className="color-editor">{colors.map(([key,label])=><label key={key}><span>{label}</span><div><input type="color" value={theme[key]||"#000000"} onChange={e=>key==="boardLight"?setBoardLight(e.target.value):key==="boardDark"?setBoardDark(e.target.value):updateColor(key,e.target.value)}/><code>{theme[key]|| (key==="boardLight"?boardLight:boardDark)}</code></div></label>)}</div></GlassCard><GlassCard><div className="section-heading compact"><div><span className="eyebrow">BOARD EXPERIENCE</span><h3>تجربة الرقعة</h3></div></div><div className="setting-row"><div><b>الحركة والانتقالات</b><small>تأثيرات سلسة عند تحريك القطع</small></div><input type="checkbox" defaultChecked/></div><div className="setting-row"><div><b>تمييز آخر نقلة</b><small>إظهار المربعين السابق والحالي</small></div><input type="checkbox" defaultChecked/></div><div className="setting-row"><div><b>إظهار إحداثيات الرقعة</b><small>إظهار الحروف والأرقام حول اللوحة</small></div><input type="checkbox" defaultChecked/></div></GlassCard></div></div>;
  }

  function renderPlaceholder(id) {
    const content={
      online:{icon:Globe2,title:"اللعب عبر الإنترنت",desc:"مباريات مباشرة، غرف خاصة، دعوة الأصدقاء، مطابقة الخصوم، وساعات متزامنة.",items:["إنشاء غرفة خاصة ومشاركة رابط الدعوة","البحث عن خصم عشوائي","مباريات مصنفة وغير مصنفة","إعادة الاتصال واستكمال المباراة"]},
      puzzles:{icon:Puzzle,title:"الألغاز والتكتيكات",desc:"تدرب على اكتشاف النقلات الحاسمة وتطوير رؤيتك التكتيكية.",items:["الشوكة والتثبيت والهجوم المزدوج","كش مات بنقلة أو نقلتين","تحدي يومي وسرعة الحل","ألغاز من أخطائك السابقة"]},
      learn:{icon:GraduationCap,title:"أكاديمية الشطرنج",desc:"مسار تعليمي من قواعد اللعبة إلى الافتتاحيات والنهايات.",items:["قواعد الحركة والكش والمات","مبادئ الافتتاح والسيطرة على الوسط","التكتيكات والخطط","نهايات الملك والبيادق والقطع"]},
      analysis:{icon:ChartNoAxesCombined,title:"تحليل المباريات",desc:"استورد PGN أو حلّل مباراتك، واكتشف أفضل النقلات والأخطاء.",items:["تحليل Stockfish متعدد الخطوط","منحنى تقييم المباراة","تصنيف الأخطاء والهفوات","تقرير مفهوم يشرحه المدرب الذكي"]},
      community:{icon:Trophy,title:"المجتمع والبطولات",desc:"ملفات اللاعبين، الأصدقاء، الأندية، البطولات ومشاهدة المباريات.",items:["ملفات شخصية وإحصائيات","قائمة الأصدقاء والتحديات","بطولات وأندية","مشاهدة مباريات مباشرة"]}
    };
    const c=content[id]||content.learn; const I=c.icon;
    return <div className="page-content"><div className="feature-hero"><span className="feature-icon"><I size={32}/></span><span className="eyebrow">ZEUS CHESS · {id.toUpperCase()}</span><h1>{c.title}</h1><p>{c.desc}</p><div className="feature-list">{c.items.map(x=><div key={x}><Check size={16}/>{x}</div>)}</div><div className="feature-actions"><button className="primary-button" onClick={()=>setPage("play")}><Play size={16}/> اذهب إلى اللعب</button><button className="secondary-button" onClick={()=>setPage("home")}>الرئيسية</button></div></div></div>;
  }

  function renderPage() {
    if(page==="home") return renderHome();
    if(page==="play") return renderPlay();
    if(page==="ai") return renderAI();
    if(page==="analysis") return renderAnalysis();
    if(page==="settings") return renderSettings();
    return renderPlaceholder(page);
  }

  return <div className="app-root" dir="rtl">
    <aside className={"sidebar "+(mobileMenu?"open":"")}>
      <div className="brand"><div className="brand-symbol">♞</div><div><b>ZEUS CHESS</b><small>THE CHESS UNIVERSE</small></div><IconButton icon={X} label="إغلاق القائمة" className="mobile-close" onClick={()=>setMobileMenu(false)}/></div>
      <button className="guest-profile" onClick={()=>setPage("settings")}><span className="profile-avatar">Z</span><span><b>لاعب زيوس</b><small>حساب ضيف · محلي</small></span><ChevronDown size={15}/></button>
      <nav>{["main","learn","tools","system"].map(group=><div className="nav-group" key={group}><small>{({main:"اللعب",learn:"التطوير والتعلم",tools:"الأدوات",system:"النظام"})[group]}</small>{NAV.filter(n=>n.group===group).map(n=>{const I=n.icon;return <button key={n.id} className={"nav-item "+(page===n.id?"active":"")} onClick={()=>{setPage(n.id);setMobileMenu(false);}}><I size={18}/><span>{n.label}</span>{n.id==="online"&&<i className="nav-live"/>}</button>})}</div>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-tip"><Sparkles size={16}/><span>كل مباراة فرصة لتصبح أفضل.</span></div><button className="sidebar-settings" onClick={()=>setPage("settings")}><Settings size={16}/> تخصيص تجربتك</button><small>ZEUS CHESS · OPEN SOURCE</small></div>
    </aside>
    {mobileMenu&&<button className="mobile-backdrop" aria-label="إغلاق القائمة" onClick={()=>setMobileMenu(false)}/>}
    <main className="main-area"><header className="app-topbar"><div className="topbar-left"><IconButton icon={Menu} label="القائمة" className="mobile-menu-button" onClick={()=>setMobileMenu(true)}/><div className="breadcrumb"><span>ZEUS CHESS</span><ArrowLeft size={13}/><b>{currentNav?.label||"الرئيسية"}</b></div></div><div className="topbar-right"><span className="connection-state"><span className="pulse-dot"/> محلي</span><IconButton icon={CircleHelp} label="المساعدة" onClick={()=>setStatus("المساعدة: اختر قسماً من القائمة الجانبية.")}/><IconButton icon={Bell} label="الإشعارات" onClick={()=>setStatus("لا توجد إشعارات جديدة.")}/><IconButton icon={Settings} label="الإعدادات" onClick={()=>setPage("settings")}/></div></header>{renderPage()}<footer className="app-footer"><span>ZEUS CHESS</span><span>منصة شطرنج مفتوحة وقابلة للتخصيص</span><span>v0.3 · {status}</span></footer></main>
  </div>;
}
export default App;
