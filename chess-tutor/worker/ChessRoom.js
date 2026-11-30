import { DurableObject } from "cloudflare:workers";
import { Chess } from "chess.js";

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const cleanName=(value)=>String(value||"لاعب").replace(/[<>]/g,"").trim().slice(0,24)||"لاعب";
const turnColor=(fen)=>String(fen).split(" ")[1]==="b"?"black":"white";
const other=(color)=>color==="white"?"black":"white";

export class ChessRoom extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.room=null;
    this.ready=ctx.blockConcurrencyWhile(async()=>{this.room=await ctx.storage.get("room")||null;});
  }

  async fetch(request){
    await this.ready;
    const url=new URL(request.url);
    if(url.pathname.endsWith("/init")&&request.method==="POST"){
      if(!this.room){
        const body=await request.json().catch(()=>({}));
        const baseMs=Math.max(0,Math.min(7200,Number(body.baseSeconds??600)))*1000;
        const incrementMs=Math.max(0,Math.min(60,Number(body.incrementSeconds??0)))*1000;
        const game=new Chess();
        this.room={
          id:String(body.roomId||crypto.randomUUID().slice(0,8).toUpperCase()),
          tournamentId:body.tournamentId||null,roundNo:body.roundNo||null,expectedPlayers:body.expectedPlayers||null,
          createdAt:Date.now(),startedAt:null,initialFen:game.fen(),status:"waiting",fen:game.fen(),pgn:"",
          players:{white:null,black:null},baseMs,incrementMs,
          clocks:{whiteMs:baseMs,blackMs:baseMs,lastTickAt:null},
          result:null,drawOffer:null,chat:[],lastMove:null
        };
        await this.save();
      }
      return json(this.snapshot());
    }
    if(!this.room)return json({error:"الغرفة غير موجودة."},404);
    if(url.pathname.endsWith("/state")&&request.method==="GET")return json(this.snapshot());
    if(url.pathname.endsWith("/ws")){
      if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return json({error:"WebSocket upgrade مطلوب."},400);
      const name=cleanName(url.searchParams.get("name"));
      const token=url.searchParams.get("token")||"";
      const seat=this.assignSeat(name,token,url.searchParams.get("color"),url.searchParams.get("userId"));
      const pair=new WebSocketPair();
      const [client,server]=Object.values(pair);
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({role:seat.role,color:seat.color,token:seat.token,name});
      if(this.room.status==="waiting"&&this.room.players.white&&this.room.players.black){
        this.room.status="playing";
        this.room.startedAt=Date.now();
        if(this.room.tournamentId&&this.env?.DB)await this.env.DB.prepare("UPDATE tournament_matches SET status='playing' WHERE room_id=?").bind(this.room.id).run();
        this.room.clocks.lastTickAt=Date.now();
        if(this.room.baseMs>0)await this.ctx.storage.setAlarm(Date.now()+this.room.clocks.whiteMs);
      }
      await this.save();
      server.send(JSON.stringify({type:"welcome",role:seat.role,color:seat.color,token:seat.token,state:this.snapshot()}));
      this.broadcast({type:"state",state:this.snapshot()});
      return new Response(null,{status:101,webSocket:client});
    }
    return json({error:"مسار غير معروف."},404);
  }

  assignSeat(name,token,desiredColor,userId){
    let tournamentSeat=null;
    if(this.room.expectedPlayers){
      if(userId===this.room.expectedPlayers.whiteId)tournamentSeat="white";
      else if(userId===this.room.expectedPlayers.blackId)tournamentSeat="black";
      else return {role:"spectator",color:null,token:""};
    }
    for(const color of ["white","black"]){
      const player=this.room.players[color];
      if(player&&token&&player.token===token){
        if(tournamentSeat&&color!==tournamentSeat)return {role:"spectator",color:null,token:""};
        player.name=name||player.name;player.userId=userId||player.userId||null;player.connected=true;
        return {role:"player",color,token};
      }
    }
    if(tournamentSeat){
      const existing=this.room.players[tournamentSeat];
      if(existing&&existing.userId===userId){
        const newToken=crypto.randomUUID();existing.token=newToken;existing.name=name||existing.name;existing.connected=true;
        return {role:"player",color:tournamentSeat,token:newToken};
      }
      if(existing)return {role:"spectator",color:null,token:""};
      const newToken=crypto.randomUUID();
      this.room.players[tournamentSeat]={name,token:newToken,userId,connected:true,joinedAt:Date.now()};
      return {role:"player",color:tournamentSeat,token:newToken};
    }
    if(userId){
      for(const color of ["white","black"]){
        const player=this.room.players[color];
        if(player&&player.userId===userId){
          const newToken=crypto.randomUUID();player.token=newToken;player.name=name||player.name;player.connected=true;
          return {role:"player",color,token:newToken};
        }
      }
    }
    const order=desiredColor==="white"?["white","black"]:desiredColor==="black"?["black","white"]:["white","black"];
    for(const color of order){
      if(!this.room.players[color]){
        const newToken=crypto.randomUUID();
        this.room.players[color]={name,token:newToken,userId:userId||null,connected:true,joinedAt:Date.now()};
        return {role:"player",color,token:newToken};
      }
    }
    return {role:"spectator",color:null,token:""};
  }

  snapshot(){
    const room=this.room;
    const clocks={whiteMs:room.clocks.whiteMs,blackMs:room.clocks.blackMs};
    if(room.status==="playing"&&room.baseMs>0&&room.clocks.lastTickAt){
      const elapsed=Math.max(0,Date.now()-room.clocks.lastTickAt);
      const side=turnColor(room.fen);
      clocks[side+"Ms"]=Math.max(0,clocks[side+"Ms"]-elapsed);
    }
    const game = new Chess();
    try { if (room.pgn) game.loadPgn(room.pgn); else game.load(room.fen); } catch {}
    return {
      roomId:room.id,status:room.status,fen:room.fen,pgn:room.pgn,tournamentId:room.tournamentId||null,roundNo:room.roundNo||null,
      players:{
        white:room.players.white?{id:room.players.white.userId||null,name:room.players.white.name,connected:room.players.white.connected}:null,
        black:room.players.black?{id:room.players.black.userId||null,name:room.players.black.name,connected:room.players.black.connected}:null
      },
      clocks,baseMs:room.baseMs,incrementMs:room.incrementMs,
      result:room.result,drawOffer:room.drawOffer,chat:room.chat,lastMove:room.lastMove,
      turn:turnColor(room.fen),moves:game.history().length,clockServerTime:Date.now()
    };
  }


  async persistResult(){
    if(!this.room||this.room.persisted||!this.room.result||this.room.result.reason==="aborted")return;
    const db=this.env?.DB;
    if(!db)return;
    const white=this.room.players.white;
    const black=this.room.players.black;
    const whiteId=white?.userId||null;
    let blackId=black?.userId||null;
    if(whiteId&&whiteId===blackId)blackId=null;
    const result=this.room.result.winner==="white"?"white":this.room.result.winner==="black"?"black":"draw";
    const now=new Date().toISOString();
    let whiteBefore=null,blackBefore=null,whiteDelta=0,blackDelta=0,rated=false;
    try{
      if(whiteId&&blackId&&whiteId!==blackId){
        const rows=await db.prepare("SELECT id,rating FROM profiles WHERE id IN (?,?)").bind(whiteId,blackId).all();
        const ratings=new Map((rows.results||[]).map(row=>[row.id,Number(row.rating)||1200]));
        whiteBefore=ratings.get(whiteId)??1200;blackBefore=ratings.get(blackId)??1200;
        const score=result==="white"?1:result==="black"?0:0.5;
        const expected=1/(1+Math.pow(10,(blackBefore-whiteBefore)/400));
        whiteDelta=Math.round(32*(score-expected));blackDelta=-whiteDelta;rated=true;
      }
      const statements=[];
      const whiteWin=result==="white"?1:0,blackWin=result==="black"?1:0,draw=result==="draw"?1:0;
      if(whiteId)statements.push(db.prepare("UPDATE profiles SET rating=MAX(100,rating+?),games_played=games_played+1,wins=wins+?,draws=draws+?,losses=losses+?,updated_at=? WHERE id=? AND NOT EXISTS (SELECT 1 FROM games WHERE room_id=?)").bind(rated?whiteDelta:0,whiteWin,draw,blackWin,now,whiteId,this.room.id));
      if(blackId)statements.push(db.prepare("UPDATE profiles SET rating=MAX(100,rating+?),games_played=games_played+1,wins=wins+?,draws=draws+?,losses=losses+?,updated_at=? WHERE id=? AND NOT EXISTS (SELECT 1 FROM games WHERE room_id=?)").bind(rated?blackDelta:0,blackWin,draw,whiteWin,now,blackId,this.room.id));
      if(this.room.tournamentId){
        const tournamentResult=result;
        statements.push(db.prepare("UPDATE tournament_matches SET result=?,status='finished',finished_at=? WHERE room_id=?").bind(tournamentResult,now,this.room.id));
        const whiteScore=result==="white"?1:result==="draw"?0.5:0;
        const blackScore=result==="black"?1:result==="draw"?0.5:0;
        if(whiteId)statements.push(db.prepare("UPDATE tournament_players SET score=score+? WHERE tournament_id=? AND user_id=?").bind(whiteScore,this.room.tournamentId,whiteId));
        if(blackId)statements.push(db.prepare("UPDATE tournament_players SET score=score+? WHERE tournament_id=? AND user_id=?").bind(blackScore,this.room.tournamentId,blackId));
      }
      const gameId=crypto.randomUUID();
      statements.push(db.prepare("INSERT OR IGNORE INTO games (id,room_id,white_user_id,black_user_id,white_name,black_name,pgn,initial_fen,result,reason,base_ms,increment_ms,rated,white_rating_before,black_rating_before,white_rating_delta,black_rating_delta,started_at,ended_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .bind(gameId,this.room.id,whiteId,blackId,white?.name||"الأبيض",black?.name||"الأسود",this.room.pgn||"",this.room.initialFen||new Chess().fen(),result,this.room.result.reason,this.room.baseMs,this.room.incrementMs,rated?1:0,whiteBefore,blackBefore,rated?whiteDelta:null,rated?blackDelta:null,new Date(this.room.startedAt||this.room.createdAt).toISOString(),now));
      await db.batch(statements);
      this.room.persisted=true;
      this.room.result={...this.room.result,gameId,rated,ratingChanges:rated?{white:whiteDelta,black:blackDelta,whiteBefore,blackBefore,whiteAfter:Math.max(100,whiteBefore+whiteDelta),blackAfter:Math.max(100,blackBefore+blackDelta)}:null};
    }catch(error){
      this.room.persistError=String(error?.message||"database error").slice(0,160);
    }
  }

  async save(){await this.ctx.storage.put("room",this.room);}
  send(ws,data){try{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data));}catch{}}
  broadcast(data){for(const ws of this.ctx.getWebSockets())this.send(ws,data);}
  error(ws,message){this.send(ws,{type:"error",message});}

  async webSocketMessage(ws,message){
    await this.ready;
    if(!this.room)return;
    let data;
    try{data=JSON.parse(typeof message==="string"?message:new TextDecoder().decode(message));}
    catch{return this.error(ws,"رسالة غير صالحة.");}
    const attachment=ws.deserializeAttachment()||{role:"spectator"};
    const role=attachment.role;
    if(data.type==="ping"){this.send(ws,{type:"pong",at:Date.now()});return;}
    if(data.type==="chat"){
      const text=String(data.text||"").trim().slice(0,300);
      if(text){this.room.chat.push({name:attachment.name||"لاعب",text,at:Date.now()});this.room.chat=this.room.chat.slice(-40);await this.save();this.broadcast({type:"chat",message:this.room.chat[this.room.chat.length-1]});}
      return;
    }
    if(role!=="player"||!attachment.color)return this.error(ws,"المشاهد لا يستطيع تحريك القطع.");
    const color=attachment.color;
    if(data.type==="move"){
      if(this.room.status!=="playing")return this.error(ws,"المباراة ليست في حالة لعب.");
      if(turnColor(this.room.fen)!==color)return this.error(ws,"ليس دورك الآن.");
      const now=Date.now();
      if(this.room.baseMs>0&&this.room.clocks.lastTickAt){
        const elapsed=Math.max(0,now-this.room.clocks.lastTickAt);
        this.room.clocks[color+"Ms"]-=elapsed;
        if(this.room.clocks[color+"Ms"]<=0){
          this.room.clocks[color+"Ms"]=0;this.room.status="finished";
          this.room.result={winner:other(color),reason:"time"};this.room.clocks.lastTickAt=null;
          await this.persistResult();await this.save();this.broadcast({type:"state",state:this.snapshot()});return;
        }
      }
      const game=new Chess();
      try{if(this.room.pgn)game.loadPgn(this.room.pgn);else game.load(this.room.fen);}
      catch{return this.error(ws,"تعذّرت استعادة وضعية المباراة.");}
      let move;
      try{move=game.move({from:data.from,to:data.to,promotion:data.promotion||"q"});}
      catch{return this.error(ws,"النقلة غير قانونية.");}
      if(!move)return this.error(ws,"النقلة غير قانونية.");
      this.room.fen=game.fen();this.room.pgn=game.pgn();
      this.room.lastMove={from:move.from,to:move.to,san:move.san,color};
      if(this.room.baseMs>0){
        this.room.clocks[color+"Ms"]+=this.room.incrementMs;
        this.room.clocks.lastTickAt=now;
      }
      if(game.isGameOver()){
        this.room.status="finished";this.room.clocks.lastTickAt=null;
        this.room.result=game.isCheckmate()?{winner:color,reason:"checkmate"}:{winner:null,reason:"draw"};
        await this.ctx.storage.deleteAlarm();
      }else if(this.room.baseMs>0){
        const next=other(color);
        await this.ctx.storage.setAlarm(now+this.room.clocks[next+"Ms"]);
      }
      await this.persistResult();await this.save();this.broadcast({type:"state",state:this.snapshot()});return;
    }
    if(data.type==="draw_offer"){
      if(this.room.status!=="playing")return;
      this.room.drawOffer=color;await this.save();this.broadcast({type:"state",state:this.snapshot()});return;
    }
    if(data.type==="draw_accept"){
      if(this.room.status==="playing"&&this.room.drawOffer&&this.room.drawOffer!==color){
        this.room.status="finished";this.room.result={winner:null,reason:"draw-agreement"};
        this.room.clocks.lastTickAt=null;await this.ctx.storage.deleteAlarm();await this.persistResult();await this.save();
        this.broadcast({type:"state",state:this.snapshot()});
      }return;
    }
    if(data.type==="resign"){
      if(this.room.status==="playing"){
        this.room.status="finished";this.room.result={winner:other(color),reason:"resignation"};
        this.room.clocks.lastTickAt=null;await this.ctx.storage.deleteAlarm();await this.persistResult();await this.save();
        this.broadcast({type:"state",state:this.snapshot()});
      }return;
    }
    if(data.type==="abort"){
      if(this.room.tournamentId)return this.error(ws,"لا يمكن إلغاء مباراة ضمن بطولة بعد بدء الجولة.");
      if(this.room.status==="playing"&&!this.room.pgn){
        this.room.status="finished";this.room.result={winner:null,reason:"aborted"};
        this.room.clocks.lastTickAt=null;await this.ctx.storage.deleteAlarm();await this.save();
        this.broadcast({type:"state",state:this.snapshot()});
      }return;
    }
    return this.error(ws,"أمر غير معروف.");
  }

  async webSocketClose(ws){
    await this.ready;
    const a=ws.deserializeAttachment();
    if(a?.role==="player"&&a.color&&this.room?.players[a.color]){
      this.room.players[a.color].connected=false;
      await this.save();this.broadcast({type:"state",state:this.snapshot()});
    }
  }

  async webSocketError(ws,error){
    try{ws.close(1011,"WebSocket error");}catch{}
  }

  async alarm(){
    await this.ready;
    if(!this.room||this.room.status!=="playing"||this.room.baseMs<=0||!this.room.clocks.lastTickAt)return;
    const color=turnColor(this.room.fen);
    const elapsed=Math.max(0,Date.now()-this.room.clocks.lastTickAt);
    this.room.clocks[color+"Ms"]-=elapsed;
    this.room.clocks.lastTickAt=null;
    if(this.room.clocks[color+"Ms"]<=0){
      this.room.clocks[color+"Ms"]=0;this.room.status="finished";
      this.room.result={winner:other(color),reason:"time"};
      await this.persistResult();await this.save();this.broadcast({type:"state",state:this.snapshot()});return;
    }
    this.room.clocks.lastTickAt=Date.now();
    await this.save();
    await this.ctx.storage.setAlarm(Date.now()+this.room.clocks[color+"Ms"]);
  }
}
