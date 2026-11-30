const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":"*"}});
const clean=(v,max=80)=>String(v??"").replace(/[<>]/g,"").trim().slice(0,max);
const id=()=>crypto.randomUUID();
const tokenHash=async(token)=>{
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
 return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,"0")).join("");
};
const publicProfile=(p)=>p?({
 id:p.id,username:p.username,displayName:p.display_name,bio:p.bio||"",
 avatarSeed:p.avatar_seed,rating:p.rating,gamesPlayed:p.games_played,
 wins:p.wins,draws:p.draws,losses:p.losses,createdAt:p.created_at
}):null;

export async function profileFromToken(env,token){
 if(!env?.DB||!token)return null;
 const hash=await tokenHash(token);
 return await env.DB.prepare("SELECT * FROM profiles WHERE token_hash = ?").bind(hash).first();
}
export async function authenticateRequest(request,env){
 const url=new URL(request.url);
 const token=(request.headers.get("authorization")||"").replace(/^Bearer\s+/i,"")||url.searchParams.get("auth")||"";
 return await profileFromToken(env,token);
}
async function requireUser(request,env){
 const profile=await authenticateRequest(request,env);
 return profile?{profile,token:(request.headers.get("authorization")||"").replace(/^Bearer\s+/i,"")||new URL(request.url).searchParams.get("auth")||""}:null;
}
async function createProfile(env,displayName){
 const name=clean(displayName,24)||"لاعب زيوس";
 const userId=id();
 const token=crypto.randomUUID().replace(/-/g,"")+crypto.randomUUID().replace(/-/g,"");
 const hash=await tokenHash(token);
 const base=name.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu,"").slice(0,16)||"zeus";
 const username=base+"_"+crypto.randomUUID().slice(0,4);
 const avatarSeed=crypto.randomUUID().slice(0,8);
 await env.DB.prepare("INSERT INTO profiles (id,token_hash,username,display_name,avatar_seed) VALUES (?,?,?,?,?)")
  .bind(userId,hash,username,name,avatarSeed).run();
 const profile=await env.DB.prepare("SELECT * FROM profiles WHERE id = ?").bind(userId).first();
 return {profile,token};
}


async function createTournamentRound(env,tournament,roundNo,players){
 if(!env.CHESS_ROOM)throw new Error("خدمة غرف المباريات غير مهيأة.");
 const sorted=[...players].sort((a,b)=>(Number(b.score)||0)-(Number(a.score)||0)||(Number(b.rating)||1200)-(Number(a.rating)||1200));
 const previous=await env.DB.prepare("SELECT white_user_id,black_user_id FROM tournament_matches WHERE tournament_id=?").bind(tournament.id).all();
 const played=new Set((previous.results||[]).map(m=>[m.white_user_id,m.black_user_id].sort().join(":")));
 const paired=new Set();const matches=[];const statements=[];
 for(let i=0;i<sorted.length;i++){
  const white=sorted[i];if(paired.has(white.id))continue;
  let black=sorted.slice(i+1).find(p=>!paired.has(p.id)&&!played.has([white.id,p.id].sort().join(":")));
  if(!black)black=sorted.slice(i+1).find(p=>!paired.has(p.id));
  if(!black){
   paired.add(white.id);
   statements.push(env.DB.prepare("UPDATE tournament_players SET score=score+1 WHERE tournament_id=? AND user_id=?").bind(tournament.id,white.id));
   continue;
  }
  paired.add(white.id);paired.add(black.id);
  const roomId=crypto.randomUUID().replace(/-/g,"").slice(0,8).toUpperCase();
  const stub=env.CHESS_ROOM.get(env.CHESS_ROOM.idFromName(roomId));
  const init=await stub.fetch("https://room/init",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({
   roomId,baseSeconds:tournament.base_seconds,incrementSeconds:tournament.increment_seconds,
   tournamentId:tournament.id,roundNo,expectedPlayers:{whiteId:white.id,blackId:black.id}
  })});
  if(!init.ok)throw new Error("تعذّر تجهيز غرفة إحدى مباريات البطولة.");
  const matchId=id();
  statements.push(env.DB.prepare("INSERT INTO tournament_matches (id,tournament_id,round_no,white_user_id,black_user_id,room_id) VALUES (?,?,?,?,?,?)").bind(matchId,tournament.id,roundNo,white.id,black.id,roomId));
  matches.push({id:matchId,room_id:roomId,round_no:roundNo,white_name:white.display_name,black_name:black.display_name,white_user_id:white.id,black_user_id:black.id,status:"waiting"});
 }
 if(statements.length)await env.DB.batch(statements);
 return matches;
}

export async function handleSocialApi(request,env,url){
 if(!env?.DB)return json({error:"قاعدة البيانات غير مهيأة."},503);
 const path=url.pathname.split("/").filter(Boolean);
 const method=request.method;

 if(path[1]==="profile"&&path.length===2&&method==="POST"){
  const body=await request.json().catch(()=>({}));
  if(body.token){
   const existing=await profileFromToken(env,String(body.token));
   if(existing){
    const name=clean(body.displayName,24);
    if(name&&name!==existing.display_name){
     await env.DB.prepare("UPDATE profiles SET display_name=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(name,existing.id).run();
     existing.display_name=name;
    }
    return json({profile:publicProfile(existing),token:String(body.token)});
   }
  }
  try{const created=await createProfile(env,body.displayName);return json({profile:publicProfile(created.profile),token:created.token},201);}
  catch(e){return json({error:e?.message||"تعذّر إنشاء الملف الشخصي."},500);}
 }

 if(path[1]==="profile"&&path[2]==="me"&&path.length===3&&method==="GET"){
  const auth=await requireUser(request,env);return auth?json({profile:publicProfile(auth.profile)}):json({error:"يلزم تسجيل ملف شخصي."},401);
 }
 if(path[1]==="profile"&&path[2]==="me"&&path.length===3&&method==="PATCH"){
  const auth=await requireUser(request,env);if(!auth)return json({error:"يلزم تسجيل ملف شخصي."},401);
  const body=await request.json().catch(()=>({}));
  const name=clean(body.displayName,24);const bio=clean(body.bio,240);
  if(!name)return json({error:"اسم العرض مطلوب."},400);
  await env.DB.prepare("UPDATE profiles SET display_name=?,bio=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(name,bio,auth.profile.id).run();
  const profile=await env.DB.prepare("SELECT * FROM profiles WHERE id=?").bind(auth.profile.id).first();
  return json({profile:publicProfile(profile)});
 }

 if(path[1]==="profile"&&path[2]==="me"&&path[3]==="games"&&method==="GET"){
  const auth=await requireUser(request,env);if(!auth)return json({error:"يلزم تسجيل ملف شخصي."},401);
  const result=await env.DB.prepare("SELECT * FROM games WHERE white_user_id=? OR black_user_id=? ORDER BY ended_at DESC LIMIT 50").bind(auth.profile.id,auth.profile.id).all();
  return json({games:result.results||[]});
 }
 if(path[1]==="profile"&&path[2]&&path[2]!=="me"&&method==="GET"){
  const profile=await env.DB.prepare("SELECT * FROM profiles WHERE id=? OR username=?").bind(path[2],path[2]).first();
  if(!profile)return json({error:"اللاعب غير موجود."},404);
  if(path[3]==="games"){
   const games=await env.DB.prepare("SELECT * FROM games WHERE white_user_id=? OR black_user_id=? ORDER BY ended_at DESC LIMIT 30").bind(profile.id,profile.id).all();
   return json({profile:publicProfile(profile),games:games.results||[]});
  }
  return json({profile:publicProfile(profile)});
 }

 if(path[1]==="leaderboard"&&method==="GET"){
  const result=await env.DB.prepare("SELECT id,username,display_name,avatar_seed,rating,games_played,wins,draws,losses FROM profiles ORDER BY rating DESC,games_played DESC LIMIT 100").all();
  return json({players:(result.results||[]).map(p=>publicProfile({...p,bio:""}))});
 }

 if(path[1]==="tournaments"&&path.length===2&&method==="GET"){
  const result=await env.DB.prepare("SELECT t.*,p.display_name AS creator_name,(SELECT COUNT(*) FROM tournament_players tp WHERE tp.tournament_id=t.id) AS players FROM tournaments t JOIN profiles p ON p.id=t.creator_id WHERE t.status IN ('registration','running') ORDER BY t.created_at DESC LIMIT 50").all();
  return json({tournaments:result.results||[]});
 }
 if(path[1]==="tournaments"&&path.length===2&&method==="POST"){
  const auth=await requireUser(request,env);if(!auth)return json({error:"يلزم تسجيل ملف شخصي."},401);
  const body=await request.json().catch(()=>({}));
  const title=clean(body.title,64);if(!title)return json({error:"اسم البطولة مطلوب."},400);
  const format=["arena","swiss","round-robin"].includes(body.format)?body.format:"arena";
  const base=Math.max(0,Math.min(7200,Number(body.baseSeconds??600)));
  const increment=Math.max(0,Math.min(60,Number(body.incrementSeconds??0)));
  const max=Math.max(2,Math.min(512,Number(body.maxPlayers??32)));
  const tournamentId=id();
  await env.DB.prepare("INSERT INTO tournaments (id,title,description,creator_id,format,base_seconds,increment_seconds,max_players,starts_at) VALUES (?,?,?,?,?,?,?,?,?)")
   .bind(tournamentId,title,clean(body.description,500),auth.profile.id,format,base,increment,max,body.startsAt||null).run();
  await env.DB.prepare("INSERT INTO tournament_players (tournament_id,user_id) VALUES (?,?)").bind(tournamentId,auth.profile.id).run();
  const tournament=await env.DB.prepare("SELECT * FROM tournaments WHERE id=?").bind(tournamentId).first();
  return json({tournament},201);
 }
 if(path[1]==="tournaments"&&path[2]&&path[3]==="join"&&method==="POST"){
  const auth=await requireUser(request,env);if(!auth)return json({error:"يلزم تسجيل ملف شخصي."},401);
  const t=await env.DB.prepare("SELECT * FROM tournaments WHERE id=?").bind(path[2]).first();
  if(!t)return json({error:"البطولة غير موجودة."},404);
  if(t.status!=="registration")return json({error:"التسجيل في هذه البطولة مغلق."},409);
  const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM tournament_players WHERE tournament_id=?").bind(t.id).first();
  if((count?.n||0)>=t.max_players)return json({error:"اكتمل عدد المشاركين."},409);
  await env.DB.prepare("INSERT OR IGNORE INTO tournament_players (tournament_id,user_id) VALUES (?,?)").bind(t.id,auth.profile.id).run();
  return json({joined:true});
 }

 if(path[1]==="clubs"&&path.length===2&&method==="GET"){
  const result=await env.DB.prepare("SELECT c.*,p.display_name AS owner_name,(SELECT COUNT(*) FROM club_members m WHERE m.club_id=c.id) AS members FROM clubs c JOIN profiles p ON p.id=c.owner_id WHERE c.visibility='public' ORDER BY members DESC LIMIT 50").all();
  return json({clubs:result.results||[]});
 }
 if(path[1]==="clubs"&&path.length===2&&method==="POST"){
  const auth=await requireUser(request,env);if(!auth)return json({error:"يلزم تسجيل ملف شخصي."},401);
  const body=await request.json().catch(()=>({}));const name=clean(body.name,48);
  if(!name)return json({error:"اسم النادي مطلوب."},400);
  const clubId=id();const slug=name.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu,"-").slice(0,36)+"-"+crypto.randomUUID().slice(0,4);
  await env.DB.prepare("INSERT INTO clubs (id,slug,name,description,owner_id,visibility) VALUES (?,?,?,?,?,?)").bind(clubId,slug,name,clean(body.description,300),auth.profile.id,body.visibility==="private"?"private":"public").run();
  await env.DB.prepare("INSERT INTO club_members (club_id,user_id,role) VALUES (?,?, 'owner')").bind(clubId,auth.profile.id).run();
  return json({club:await env.DB.prepare("SELECT * FROM clubs WHERE id=?").bind(clubId).first()},201);
 }
 if(path[1]==="clubs"&&path[2]&&path[3]==="join"&&method==="POST"){
  const auth=await requireUser(request,env);if(!auth)return json({error:"يلزم تسجيل ملف شخصي."},401);
  const club=await env.DB.prepare("SELECT * FROM clubs WHERE id=? AND visibility='public'").bind(path[2]).first();
  if(!club)return json({error:"النادي غير موجود."},404);
  await env.DB.prepare("INSERT OR IGNORE INTO club_members (club_id,user_id) VALUES (?,?)").bind(club.id,auth.profile.id).run();
  return json({joined:true});
 }

 if(path[1]==="friends"&&path.length===2&&method==="GET"){
  const auth=await requireUser(request,env);if(!auth)return json({error:"يلزم تسجيل ملف شخصي."},401);
  const result=await env.DB.prepare("SELECT f.*,a.display_name AS requester_name,b.display_name AS addressee_name,a.username AS requester_username,b.username AS addressee_username FROM friendships f JOIN profiles a ON a.id=f.requester_id JOIN profiles b ON b.id=f.addressee_id WHERE f.requester_id=? OR f.addressee_id=? ORDER BY f.created_at DESC LIMIT 100").bind(auth.profile.id,auth.profile.id).all();
  return json({friends:result.results||[]});
 }
 if(path[1]==="friends"&&path.length===2&&method==="POST"){
  const auth=await requireUser(request,env);if(!auth)return json({error:"يلزم تسجيل ملف شخصي."},401);
  const body=await request.json().catch(()=>({}));const target=await env.DB.prepare("SELECT id FROM profiles WHERE id=? OR username=?").bind(String(body.userId||""),String(body.username||"")).first();
  if(!target||target.id===auth.profile.id)return json({error:"لا يمكن إرسال طلب إلى هذا اللاعب."},400);
  await env.DB.prepare("INSERT OR IGNORE INTO friendships (requester_id,addressee_id,status) VALUES (?,?,'pending')").bind(auth.profile.id,target.id).run();
  return json({requested:true},201);
 }
 if(path[1]==="friends"&&path[2]&&path[3]==="accept"&&method==="POST"){
  const auth=await requireUser(request,env);if(!auth)return json({error:"يلزم تسجيل ملف شخصي."},401);
  const result=await env.DB.prepare("UPDATE friendships SET status='accepted' WHERE requester_id=? AND addressee_id=? AND status='pending'").bind(path[2],auth.profile.id).run();
  return json({accepted:(result.meta?.changes||0)>0});
 }
 return json({error:"المسار غير موجود."},404);
}
