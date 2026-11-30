import { useEffect, useRef, useState } from 'react';
import { connectRoom, disconnectRoom, sendRoomMessage } from '../../online/connection';
import { ensureProfile, readStoredProfile } from '../../profile/profileStore';
import { useOnlineStore } from '../../online/onlineStore';
import { useGameStore } from '../../store/gameStore';
import styles from './OnlinePanel.module.css';

const API_KEY='zeus.chess.realtime.api';
function apiDefault(){try{return localStorage.getItem(API_KEY)||window.location.origin;}catch{return window.location.origin;}}
function clockText(ms:number){const sec=Math.max(0,Math.ceil(ms/1000));return Math.floor(sec/60).toString().padStart(2,'0')+':'+(sec%60).toString().padStart(2,'0');}
export function OnlinePanel(){
 const [apiBase,setApiBase]=useState(apiDefault);
 const [name,setName]=useState(readStoredProfile()?.profile.displayName||'لاعب زيوس');
 const [roomCode,setRoomCode]=useState('');
 const [baseSeconds,setBaseSeconds]=useState(600);
 const [incrementSeconds,setIncrementSeconds]=useState(0);
 const [chatInput,setChatInput]=useState('');
 const [busy,setBusy]=useState(false);
 const [searching,setSearching]=useState(false);
 const [matchStatus,setMatchStatus]=useState('');
 const matchSocket=useRef<WebSocket|null>(null);
 const [clockTick,setClockTick]=useState(Date.now());
 const autoJoined=useRef(false);
 const active=useOnlineStore(s=>s.active);
 const connected=useOnlineStore(s=>s.connected);
 const roomId=useOnlineStore(s=>s.roomId);
 const tournamentId=useOnlineStore(s=>s.tournamentId);
 const color=useOnlineStore(s=>s.color);
 const role=useOnlineStore(s=>s.role);
 const status=useOnlineStore(s=>s.status);
 const players=useOnlineStore(s=>s.players);
 const clocks=useOnlineStore(s=>s.clocks);
 const result=useOnlineStore(s=>s.result);
 const drawOffer=useOnlineStore(s=>s.drawOffer);
 const chat=useOnlineStore(s=>s.chat);
 const error=useOnlineStore(s=>s.error);
 const turn=useOnlineStore(s=>s.turn);
 const baseMs=useOnlineStore(s=>s.baseMs);
 const clockReceivedAt=useOnlineStore(s=>s.clockReceivedAt);
 const moves=useGameStore(s=>s.moves.length);
 useEffect(()=>{const id=window.setInterval(()=>setClockTick(Date.now()),1000);return()=>window.clearInterval(id);},[]);
 function showClock(side:'white'|'black'){let value=side==='white'?clocks.whiteMs:clocks.blackMs;if(status==='playing'&&turn===side&&clockReceivedAt)value-=Math.max(0,clockTick-clockReceivedAt);return baseMs?clockText(value):'∞';}
 useEffect(()=>{
  const room=new URLSearchParams(window.location.search).get('room');
  if(room&&!autoJoined.current){autoJoined.current=true;setRoomCode(room.toUpperCase());void join(room.toUpperCase());}
  return ()=>{try{matchSocket.current?.close(1000,'Panel closed');}catch{}};
 },[]);
 function saveApi(){try{localStorage.setItem(API_KEY,apiBase.trim());}catch{}}
 async function connect(code:string,preferredColor?:'white'|'black'){
  try{
   const base=apiBase.trim()||window.location.origin;
   const profile=await ensureProfile(base,name);
   const token=sessionStorage.getItem('zeus-room-token:'+code)||'';
   connectRoom(base,code,profile.profile.displayName,token,preferredColor,profile.token);
   setRoomCode(code);
  }catch(e){useOnlineStore.getState().setError(e instanceof Error?e.message:'تعذّر الاتصال بالغرفة.');}
 }
 function cancelSearch(){
  try{matchSocket.current?.send(JSON.stringify({type:'cancel'}));matchSocket.current?.close(1000,'Cancelled');}catch{}
  matchSocket.current=null;setSearching(false);setMatchStatus('تم إلغاء البحث.');
 }
 async function searchRandom(){
  if(searching)return;
  saveApi();
  let base=apiBase.trim()||window.location.origin;
  while(base.endsWith('/'))base=base.slice(0,-1);
  try{
  const profile=await ensureProfile(base,name);
  const wsBase=base.replace(/^http:/,'ws:').replace(/^https:/,'wss:');
  const query=new URLSearchParams({name:profile.profile.displayName,baseSeconds:String(baseSeconds),incrementSeconds:String(incrementSeconds),auth:profile.token});
  const ws=new WebSocket(wsBase+'/api/matchmaking/ws?'+query.toString());
  matchSocket.current=ws;setSearching(true);setMatchStatus('جارٍ البحث عن لاعب مناسب...');
  ws.onmessage=(event)=>{
   let data:any;try{data=JSON.parse(String(event.data));}catch{return;}
   if(data.type==='queued'){setMatchStatus('أنت في قائمة الانتظار. نبحث عن منافس...');return;}
   if(data.type==='matched'){
    setSearching(false);setMatchStatus('تم العثور على منافس. جارٍ فتح المباراة...');
    try{ws.close(1000,'Matched');}catch{}
    matchSocket.current=null;
    void connect(String(data.roomId),data.color==='black'?'black':'white');
    return;
   }
   if(data.type==='error'){setMatchStatus(String(data.message||'تعذرت المطابقة.'));setSearching(false);}
  };
  ws.onerror=()=>{setMatchStatus('تعذّر الاتصال بخدمة المطابقة.');setSearching(false);};
  ws.onclose=()=>{if(matchSocket.current===ws){matchSocket.current=null;setSearching(false);}};
  }catch(e){setSearching(false);setMatchStatus(e instanceof Error?e.message:'تعذّر بدء البحث.');}
 }
 async function createRoom(){
  setBusy(true);
  try{
   saveApi();
   const response=await fetch((apiBase.trim()||window.location.origin).replace(/\/+$/,'')+'/api/rooms',{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({baseSeconds,incrementSeconds})
   });
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||'تعذّر إنشاء الغرفة.');
   await connect(String(data.roomId));
  }catch(e){alert(e instanceof Error?e.message:'تعذّر إنشاء الغرفة.');}
  finally{setBusy(false);}
 }
 async function join(code=roomCode){
  const normalized=code.trim().toUpperCase();
  if(!normalized)return;
  saveApi();
  await connect(normalized);
 }
 async function copyInvite(){
  if(!roomId)return;
  const url=new URL(window.location.href);url.searchParams.set('room',roomId);
  try{await navigator.clipboard.writeText(url.toString());}
  catch{try{await navigator.clipboard.writeText(roomId);}catch{}}
 }
 function leave(){cancelSearch();disconnectRoom();setRoomCode('');}
 function sendChat(){
  const text=chatInput.trim();if(!text)return;
  sendRoomMessage({type:'chat',text});setChatInput('');
 }
 const finished=result?result.reason==='checkmate'?'كش مات':result.reason==='resignation'?'استسلام':result.reason==='time'?'انتهاء الوقت':result.reason==='draw-agreement'?'تعادل بالاتفاق':'انتهت المباراة':'';
 return <div className={styles.panel} dir="rtl">
  <header className={styles.header}><div><span className={styles.eyebrow}>ZEUS LIVE MATCH</span><h2>اللعب عبر الإنترنت</h2><p>أنشئ غرفة خاصة وتحدَّ صديقك مباشرة.</p></div><span className={connected?styles.connected:styles.offline}><i/>{connected?'متصل':'غير متصل'}</span></header>
  {!active&&<section className={styles.setup}>
   <label>اسم اللاعب<input value={name} onChange={e=>setName(e.target.value)} maxLength={24}/></label>
   <label>عنوان خادم المباريات<input value={apiBase} onChange={e=>setApiBase(e.target.value)} placeholder="https://your-chess-worker.workers.dev"/></label>
   <div className={styles.controls}><label>الوقت<select value={baseSeconds} onChange={e=>setBaseSeconds(Number(e.target.value))}><option value={60}>1 دقيقة</option><option value={180}>3 دقائق</option><option value={300}>5 دقائق</option><option value={600}>10 دقائق</option><option value={900}>15 دقيقة</option><option value={1800}>30 دقيقة</option><option value={0}>دون ساعة</option></select></label><label>إضافة لكل نقلة<select value={incrementSeconds} onChange={e=>setIncrementSeconds(Number(e.target.value))}><option value={0}>0 ثانية</option><option value={1}>1 ثانية</option><option value={2}>2 ثانية</option><option value={5}>5 ثوانٍ</option><option value={10}>10 ثوانٍ</option></select></label></div>
   <button className={styles.primary} onClick={()=>void createRoom()} disabled={busy||searching}>{busy?'جارٍ الإنشاء...':'إنشاء غرفة خاصة'}</button>
   <button className={styles.matchButton} onClick={searching?cancelSearch:()=>void searchRandom()}>{searching?'إلغاء البحث':'ابحث عن خصم عشوائي'}</button>
   {matchStatus&&<p className={styles.hint} role="status">{matchStatus}</p>}
   <div className={styles.join}><input value={roomCode} onChange={e=>setRoomCode(e.target.value.toUpperCase())} placeholder="أدخل رمز الغرفة"/><button onClick={()=>join()} disabled={!roomCode.trim()}>انضمام</button></div>
   <small className={styles.hint}>أنشئ غرفة ثم أرسل رابط الدعوة لصديقك. أول لاعب يأخذ الأبيض والثاني الأسود.</small>
  </section>}
  {active&&<section className={styles.room}>
   <div className={styles.roomHead}><div><span className={styles.eyebrow}>ROOM CODE</span><strong>{roomId}</strong><small>{status==='waiting'?'بانتظار اللاعب الثاني':status==='playing'?'المباراة جارية':'المباراة منتهية'}</small></div><div className={styles.roomActions}><button onClick={()=>void copyInvite()}>نسخ رابط الدعوة</button><button onClick={leave}>مغادرة</button></div></div>
   <div className={styles.players}>
    <div className={styles.player}><span className={styles.piece}>♔</span><div><b>{players.white?.name||'بانتظار الأبيض'}</b><small>الأبيض {color==='white'?'· أنت':''}</small></div><strong>{showClock('white')}</strong></div>
    <div className={styles.player}><span className={styles.piece}>♚</span><div><b>{players.black?.name||'بانتظار الأسود'}</b><small>الأسود {color==='black'?'· أنت':''}</small></div><strong>{showClock('black')}</strong></div>
   </div>
   {!connected&&<div className={styles.wait}>انقطع الاتصال. يمكنك إعادة الاتصال دون فقدان المباراة. <button onClick={()=>connect(roomId||roomCode)}>إعادة الاتصال</button></div>}
   {connected&&role==='spectator'&&<p className={styles.wait}>دخلت كمشاهد؛ مقعدا اللاعبين مشغولان.</p>}
   {finished&&<p className={styles.result}>{finished}{result?.winner?' — الفائز '+(result.winner==='white'?'الأبيض':'الأسود'):''}</p>}
   <div className={styles.matchActions}>
    <button onClick={()=>sendRoomMessage({type:'draw_offer'})} disabled={!connected||status!=='playing'}>عرض التعادل</button>
    {drawOffer&&drawOffer!==color&&<button onClick={()=>sendRoomMessage({type:'draw_accept'})}>قبول التعادل</button>}
    <button onClick={()=>sendRoomMessage({type:'resign'})} disabled={!connected||status!=='playing'}>استسلام</button>
    <button onClick={()=>sendRoomMessage({type:'abort'})} disabled={!connected||status!=='playing'||moves>0||!!tournamentId}>إلغاء المباراة</button>
   </div>
   <div className={styles.chat}><b>محادثة المباراة</b><div className={styles.messages}>{chat.map((m,i)=><p key={i}><strong>{m.name}:</strong> {m.text}</p>)}</div><div className={styles.chatInput}><input value={chatInput} onChange={e=>setChatInput(e.target.value)} onKeyDown={e=>e.key==='Enter'&&sendChat()} maxLength={300} placeholder="اكتب رسالة..."/><button onClick={sendChat}>إرسال</button></div></div>
   {error&&<p className={styles.error} role="alert">{error}</p>}
  </section>}
 </div>;
}
