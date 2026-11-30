import { useEffect, useState } from 'react';
import { ensureProfile, profileFetch, readStoredProfile } from '../../profile/profileStore';
import { useUiStore } from '../../store/uiStore';
import styles from './CommunityPanel.module.css';
const api=()=>window.location.origin;
type Player={id:string;username:string;display_name:string;rating:number;games_played:number;wins:number};
type Tournament={id:string;title:string;description:string;format:string;base_seconds:number;increment_seconds:number;max_players:number;status:string;players:number;creator_name:string;creator_id:string};
type TournamentDetail={tournament:Tournament;participants:{user_id:string;score:number;username:string;display_name:string;rating:number}[];matches:{id:string;room_id:string;round_no:number;white_name:string;black_name:string;status:string;result:string|null}[]};
type Club={id:string;name:string;description:string;members:number;owner_name:string};
export function CommunityPanel(){
 const [players,setPlayers]=useState<Player[]>([]);
 const [tournaments,setTournaments]=useState<Tournament[]>([]);
 const [clubs,setClubs]=useState<Club[]>([]);
 const [friends,setFriends]=useState<any[]>([]);
 const [selectedTournament,setSelectedTournament]=useState<TournamentDetail|null>(null);
 const setTab=useUiStore(s=>s.setActiveTab);
 const [friendName,setFriendName]=useState('');
 const [tournamentTitle,setTournamentTitle]=useState('');
 const [clubName,setClubName]=useState('');
 const [showTournament,setShowTournament]=useState(false);
 const [showClub,setShowClub]=useState(false);
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const currentName=()=>readStoredProfile()?.profile.displayName||'لاعب زيوس';
 async function refresh(){
  const [lb,ts,cs]=await Promise.all([
   fetch(api()+'/api/leaderboard').then(r=>r.json()),
   fetch(api()+'/api/tournaments').then(r=>r.json()),
   fetch(api()+'/api/clubs').then(r=>r.json())
  ]);
  setPlayers(lb.players||[]);setTournaments(ts.tournaments||[]);setClubs(cs.clubs||[]);
  try{await ensureProfile(api(),currentName());const fs=await profileFetch<{friends:any[]}>(api(),'/api/friends');setFriends(fs.friends||[]);}catch{}
 }
 useEffect(()=>{void refresh().catch(e=>setNotice(e instanceof Error?e.message:'تعذّر تحميل المجتمع.'));},[]);
 async function createTournament(){
  if(!tournamentTitle.trim())return;setBusy(true);
  try{await ensureProfile(api(),currentName());await profileFetch(api(),'/api/tournaments',{method:'POST',body:JSON.stringify({title:tournamentTitle,format:'swiss',baseSeconds:600,incrementSeconds:0,maxPlayers:32})});setTournamentTitle('');setShowTournament(false);setNotice('تم إنشاء البطولة.');await refresh();}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّر إنشاء البطولة.');}finally{setBusy(false);}
 }
 async function openTournament(id:string){
  try{const response=await fetch(api()+'/api/tournaments/'+id);const data=await response.json();if(!response.ok)throw new Error(data.error||'تعذّر تحميل البطولة.');setSelectedTournament(data as TournamentDetail);}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّر تحميل البطولة.');}
 }
 async function startTournament(id:string){
  try{await ensureProfile(api(),currentName());await profileFetch(api(),'/api/tournaments/'+id+'/start',{method:'POST'});setNotice('بدأت البطولة وتم إنشاء الجولة الأولى.');await refresh();await openTournament(id);}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّر بدء البطولة.');}
 }
 async function nextRound(id:string){
  try{await profileFetch(api(),'/api/tournaments/'+id+'/next-round',{method:'POST'});setNotice('تم إنشاء الجولة التالية.');await refresh();await openTournament(id);}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّر إنشاء الجولة التالية.');}
 }
 function playTournamentRoom(roomId:string){
  const url=new URL(window.location.href);url.searchParams.set('room',roomId);window.history.pushState({},'',url);setTab('friend');
 }
 async function joinTournament(id:string){
  try{await ensureProfile(api());await profileFetch(api(),'/api/tournaments/'+id+'/join',{method:'POST'});setNotice('تم تسجيلك في البطولة.');await refresh();}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّر الانضمام إلى البطولة.');}
 }
 async function createClub(){
  if(!clubName.trim())return;setBusy(true);
  try{await ensureProfile(api());await profileFetch(api(),'/api/clubs',{method:'POST',body:JSON.stringify({name:clubName,description:'نادٍ لمجتمع Zeus Chess'})});setClubName('');setShowClub(false);setNotice('تم إنشاء النادي.');await refresh();}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّر إنشاء النادي.');}finally{setBusy(false);}
 }
 async function joinClub(id:string){
  try{await ensureProfile(api());await profileFetch(api(),'/api/clubs/'+id+'/join',{method:'POST'});setNotice('انضممت إلى النادي.');await refresh();}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّر الانضمام إلى النادي.');}
 }
 async function addFriend(){
  if(!friendName.trim())return;
  try{await ensureProfile(api());await profileFetch(api(),'/api/friends',{method:'POST',body:JSON.stringify({username:friendName.trim()})});setFriendName('');setNotice('تم إرسال طلب الصداقة.');await refresh();}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّر إرسال الطلب.');}
 }
 async function acceptFriend(id:string){
  try{await profileFetch(api(),'/api/friends/'+id+'/accept',{method:'POST'});setNotice('تم قبول طلب الصداقة.');await refresh();}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّر قبول الطلب.');}
 }
 return <div className={styles.panel} dir="rtl">
  <header className={styles.header}><div><span>ZEUS CHESS COMMUNITY</span><h2>المجتمع والمنافسة</h2><p>لاعبون، تصنيفات، أندية وبطولات.</p></div><button onClick={()=>void refresh()}>تحديث</button></header>
  <section className={styles.section}><div className={styles.sectionHead}><h3>لوحة المتصدرين</h3><small>أفضل 100 لاعب</small></div>
   {players.length===0?<p className={styles.empty}>لا توجد نتائج بعد. العب مباريات مصنفة لتظهر هنا.</p>:<div className={styles.leaderboard}>{players.slice(0,20).map((p,i)=><div key={p.id}><span className={styles.rank}>{i+1}</span><div><b>{p.display_name}</b><small>@{p.username} · {p.games_played} مباراة</small></div><strong>{p.rating}</strong><button onClick={()=>setFriendName(p.username)}>إضافة صديق</button></div>)}</div>}
  </section>
  <section className={styles.section}><div className={styles.sectionHead}><h3>البطولات</h3><button onClick={()=>setShowTournament(v=>!v)}>إنشاء بطولة</button></div>
   {showTournament&&<div className={styles.form}><input value={tournamentTitle} onChange={e=>setTournamentTitle(e.target.value)} placeholder="اسم البطولة"/><button onClick={()=>void createTournament()} disabled={busy||!tournamentTitle.trim()}>إنشاء</button></div>}
   {tournaments.length===0?<p className={styles.empty}>لا توجد بطولات مفتوحة حالياً.</p>:<div className={styles.cards}>{tournaments.map(t=><article key={t.id}><div><b>{t.title}</b><small>{t.format==='arena'?'أرينا':t.format==='swiss'?'سويسري':'دوري'} · {Math.round(t.base_seconds/60)} دقيقة · {t.players}/{t.max_players} لاعب</small><small>المنظم: {t.creator_name} · {t.status==='registration'?'التسجيل مفتوح':'جارية'}</small></div>{t.status==='registration'?<button onClick={()=>void joinTournament(t.id)}>انضمام</button>:<button onClick={()=>void openTournament(t.id)}>عرض</button>}{t.creator_id===readStoredProfile()?.profile.id&&t.status==='registration'&&<button onClick={()=>void startTournament(t.id)}>ابدأ</button>}</article>)}</div>}
  </section>
    {selectedTournament&&<section className={styles.section}>
   <div className={styles.sectionHead}><h3>{selectedTournament.tournament.title}</h3><button onClick={()=>setSelectedTournament(null)}>إغلاق</button></div>
   <p className={styles.empty}>الجولات والمشاركون والنتائج. يبدأ المنظم الجولة التالية بعد انتهاء مباريات الجولة الحالية.</p>
   <div className={styles.sectionHead}><b>الترتيب</b><small>{selectedTournament.participants.length} مشارك</small></div>
   <div className={styles.leaderboard}>{selectedTournament.participants.map((p,i)=><div key={p.user_id}><span className={styles.rank}>{i+1}</span><div><b>{p.display_name}</b><small>@{p.username} · {p.rating}</small></div><strong>{p.score.toFixed(1)}</strong></div>)}</div>
   <div className={styles.sectionHead}><b>المباريات</b><small>{selectedTournament.matches.length} مباراة</small></div>
   <div className={styles.cards}>{selectedTournament.matches.map(m=><article key={m.id}><div><b>{m.white_name} × {m.black_name}</b><small>الجولة {m.round_no} · {m.status==='finished'?'منتهية':m.status==='playing'?'جارية':'بانتظار اللاعبين'}</small></div>{m.status!=='finished'&&<button onClick={()=>playTournamentRoom(m.room_id)}>العب</button>}{m.status==='finished'&&<small>{m.result==='draw'?'تعادل':m.result==='white'?'فاز الأبيض':'فاز الأسود'}</small>}</article>)}</div>
   {selectedTournament.tournament.creator_id===readStoredProfile()?.profile.id&&selectedTournament.tournament.status==='running'&&<button className={styles.primary} onClick={()=>void nextRound(selectedTournament.tournament.id)}>إنشاء الجولة التالية</button>}
  </section>}
  <section className={styles.section}><div className={styles.sectionHead}><h3>الأندية</h3><button onClick={()=>setShowClub(v=>!v)}>إنشاء نادٍ</button></div>
   {showClub&&<div className={styles.form}><input value={clubName} onChange={e=>setClubName(e.target.value)} placeholder="اسم النادي"/><button onClick={()=>void createClub()} disabled={busy||!clubName.trim()}>إنشاء</button></div>}
   {clubs.length===0?<p className={styles.empty}>لا توجد أندية عامة بعد.</p>:<div className={styles.cards}>{clubs.map(c=><article key={c.id}><div><b>{c.name}</b><small>{c.description||'مجتمع شطرنج'}</small><small>{c.members} عضو · المؤسس: {c.owner_name}</small></div><button onClick={()=>void joinClub(c.id)}>انضمام</button></article>)}</div>}
  </section>
  <section className={styles.section}><div className={styles.sectionHead}><h3>الأصدقاء</h3><small>{friends.length} طلب أو صداقة</small></div>
   <div className={styles.form}><input value={friendName} onChange={e=>setFriendName(e.target.value)} placeholder="اسم مستخدم اللاعب"/><button onClick={()=>void addFriend()} disabled={!friendName.trim()}>إرسال طلب</button></div>
   {friends.map((f,i)=><article className={styles.friend} key={i}><div><b>{f.requester_name} ↔ {f.addressee_name}</b><small>{f.status==='accepted'?'صداقة':f.addressee_username===f.requester_username?'طلب':'طلب صداقة معلّق'}</small></div>{f.status==='pending'&&f.addressee_id===readStoredProfile()?.profile.id&&<button onClick={()=>void acceptFriend(f.requester_id)}>قبول</button>}</article>)}
  </section>
  {notice&&<p className={styles.notice} role="status">{notice}</p>}
 </div>;
}
