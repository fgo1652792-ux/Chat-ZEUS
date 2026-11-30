import { useEffect, useState } from 'react';
import { ensureProfile, profileFetch, readStoredProfile, restoreProfile, saveStoredProfile, type UserProfile } from '../../profile/profileStore';
import styles from './ProfilePanel.module.css';
const apiBase=()=>window.location.origin;
type Game={id:string;white_name:string;black_name:string;result:string;reason:string;ended_at:string;white_rating_delta:number|null;black_rating_delta:number|null};
export function ProfilePanel(){
 const [profile,setProfile]=useState<UserProfile|null>(readStoredProfile()?.profile||null);
 const [name,setName]=useState(profile?.displayName||'لاعب زيوس');
 const [bio,setBio]=useState(profile?.bio||'');
 const [token,setToken]=useState(readStoredProfile()?.token||'');
 const [restoreKey,setRestoreKey]=useState('');
 const [games,setGames]=useState<Game[]>([]);
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 async function refresh(){
  const saved=await ensureProfile(apiBase(),name);
  setProfile(saved.profile);setToken(saved.token);setName(saved.profile.displayName);setBio(saved.profile.bio||'');
  const history=await profileFetch<{games:Game[]}>(apiBase(),'/api/profile/me/games');
  setGames(history.games||[]);
 }
 useEffect(()=>{void refresh().catch(e=>setNotice(e instanceof Error?e.message:'تعذّر تحميل الملف الشخصي.'));},[]);
 async function save(){
  setBusy(true);setNotice('');
  try{const data=await profileFetch<{profile:UserProfile}>(apiBase(),'/api/profile/me',{method:'PATCH',body:JSON.stringify({displayName:name,bio})});setProfile(data.profile);const saved=readStoredProfile();if(saved)saveStoredProfile({...saved,profile:data.profile});setNotice('تم حفظ الملف الشخصي.');}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّر الحفظ.');}finally{setBusy(false);}
 }
 async function restore(){
  setBusy(true);setNotice('');
  try{const value=await restoreProfile(apiBase(),restoreKey.trim());setProfile(value.profile);setToken(value.token);setName(value.profile.displayName);setBio(value.profile.bio||'');setRestoreKey('');const history=await profileFetch<{games:Game[]}>(apiBase(),'/api/profile/me/games');setGames(history.games||[]);setNotice('تم استعادة ملفك الشخصي.');}
  catch(e){setNotice(e instanceof Error?e.message:'تعذّرت استعادة الحساب.');}finally{setBusy(false);}
 }
 async function copyToken(){try{await navigator.clipboard.writeText(token);setNotice('تم نسخ مفتاح الحساب. احتفظ به لاستعادة حسابك على جهاز آخر.');}catch{setNotice('تعذّر نسخ المفتاح.');}}
 return <div className={styles.panel} dir="rtl">
  <header className={styles.header}><div><span>ZEUS PLAYER ID</span><h2>ملف اللاعب</h2><p>حسابك المفتوح ونتائجك وتاريخ مبارياتك.</p></div><span className={styles.guest}>ملف لاعب</span></header>
  {profile&&<section className={styles.card}>
   <div className={styles.identity}><div className={styles.avatar}>{(profile.displayName||'ز').slice(0,1)}</div><div><h3>{profile.displayName}</h3><small>@{profile.username}</small></div><strong>{profile.rating} <small>تصنيف</small></strong></div>
   <div className={styles.stats}><div><b>{profile.gamesPlayed}</b><span>المباريات</span></div><div><b>{profile.wins}</b><span>الفوز</span></div><div><b>{profile.draws}</b><span>التعادل</span></div><div><b>{profile.losses}</b><span>الخسارة</span></div></div>
   <label>اسم العرض<input value={name} onChange={e=>setName(e.target.value)} maxLength={24}/></label>
   <label>نبذة قصيرة<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={240} rows={3}/></label>
   <button className={styles.primary} onClick={()=>void save()} disabled={busy}>حفظ التغييرات</button>
   <div className={styles.keyBox}><div><b>مفتاح استعادة الحساب</b><small>احتفظ به في مكان آمن لتسجيل الدخول على جهاز آخر.</small></div><button onClick={()=>void copyToken()}>نسخ المفتاح</button></div>
  </section>}
  <section className={styles.card}><b>استعادة حساب من جهاز آخر</b><p>ألصق مفتاح الحساب الذي حفظته سابقاً.</p><div className={styles.restore}><input value={restoreKey} onChange={e=>setRestoreKey(e.target.value)} placeholder="مفتاح الحساب"/><button onClick={()=>void restore()} disabled={busy||!restoreKey.trim()}>استعادة</button></div></section>
  <section className={styles.card}><div className={styles.sectionHead}><b>آخر المباريات</b><button onClick={()=>void refresh()}>تحديث</button></div>
   {games.length===0?<p>لا توجد مباريات محفوظة بعد. أكمل مباراة عبر الإنترنت لتظهر هنا.</p>:<div className={styles.games}>{games.map(g=><div key={g.id}><div><b>{g.white_name} × {g.black_name}</b><small>{new Date(g.ended_at).toLocaleString()}</small></div><strong>{g.result==='draw'?'تعادل':g.result==='white'?'فوز الأبيض':'فوز الأسود'}</strong></div>)}</div>}
  </section>
  {notice&&<p className={styles.notice} role="status">{notice}</p>}
 </div>;
}
