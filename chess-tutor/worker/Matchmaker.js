import { DurableObject } from "cloudflare:workers";

export class Matchmaker extends DurableObject {
  async fetch(request){
    if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return new Response("Expected WebSocket",{status:400});
    const url=new URL(request.url);
    const name=String(url.searchParams.get("name")||"لاعب").replace(/[<>]/g,"").trim().slice(0,24)||"لاعب";
    const baseSeconds=Math.max(0,Math.min(7200,Number(url.searchParams.get("baseSeconds")||600)));
    const incrementSeconds=Math.max(0,Math.min(60,Number(url.searchParams.get("incrementSeconds")||0)));
    const userId=url.searchParams.get("userId")||null;
    const rating=Math.max(100,Math.min(4000,Number(url.searchParams.get("rating")||1200)));
    const pair=new WebSocketPair();
    const [client,server]=Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({name,baseSeconds,incrementSeconds,userId,rating,queued:true,joinedAt:Date.now()});
    const waiting=this.ctx.getWebSockets().filter(ws=>{
      if(ws===server)return false;
      try{return ws.deserializeAttachment()?.queued===true;}catch{return false;}
    });
    if(waiting.length){
      const first=waiting.find(ws=>{try{const candidate=ws.deserializeAttachment();return candidate.userId!==userId&&Math.abs((candidate.rating||1200)-rating)<=200;}catch{return false;}})||waiting.find(ws=>{try{const candidate=ws.deserializeAttachment();return candidate.userId!==userId&&Date.now()-(candidate?.joinedAt||Date.now())>=15000;}catch{return false;}});
      if(!first){server.send(JSON.stringify({type:"queued",position:waiting.length+1}));return new Response(null,{status:101,webSocket:client});}
      const firstData=first.deserializeAttachment();
      const roomId=crypto.randomUUID().replace(/-/g,"").slice(0,8).toUpperCase();
      const stub=this.env.CHESS_ROOM.get(this.env.CHESS_ROOM.idFromName(roomId));
      const init=await stub.fetch("https://room/init",{
        method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({roomId,baseSeconds:firstData.baseSeconds,incrementSeconds:firstData.incrementSeconds})
      });
      if(!init.ok){
        try{first.send(JSON.stringify({type:"error",message:"تعذّر إنشاء المباراة."}));}catch{}
        try{server.send(JSON.stringify({type:"error",message:"تعذّر إنشاء المباراة."}));}catch{}
        first.close(1011,"Room creation failed");server.close(1011,"Room creation failed");
      }else{
        first.serializeAttachment({...firstData,queued:false});
        server.serializeAttachment({name,baseSeconds,incrementSeconds,userId,rating,queued:false,joinedAt:Date.now()});
        first.send(JSON.stringify({type:"matched",roomId,color:"white",opponent:{name,rating}}));
        server.send(JSON.stringify({type:"matched",roomId,color:"black",opponent:{name:firstData.name,rating:firstData.rating}}));
        first.close(4000,"Matched");server.close(4000,"Matched");
      }
    }else{
      server.send(JSON.stringify({type:"queued",position:1}));
    }
    return new Response(null,{status:101,webSocket:client});
  }

  async webSocketMessage(ws,message){
    let data;try{data=JSON.parse(typeof message==="string"?message:new TextDecoder().decode(message));}catch{return;}
    if(data.type==="cancel"){
      try{ws.send(JSON.stringify({type:"cancelled"}));}catch{}
      try{ws.close(1000,"Queue cancelled");}catch{}
    }
  }

  async webSocketClose(ws,code,reason){
    try{ws.close(code,reason);}catch{}
  }

  async webSocketError(ws){
    try{ws.close(1011,"Matchmaking socket error");}catch{}
  }
}
