import { currentFen, turn, useGameStore } from '../store/gameStore';
import { useOnlineStore, type RoomSnapshot } from './onlineStore';

let socket:WebSocket|null=null;
let syncing=false;
let subscribed=false;

function applySnapshot(snapshot:RoomSnapshot){
 const online=useOnlineStore.getState();
 syncing=true;
 const game=useGameStore.getState();
 if(snapshot.pgn)game.loadPgn(snapshot.pgn);
 else game.loadFen(snapshot.fen);
 const after=useGameStore.getState();
 if(online.color&&after.orientation!==online.color)after.flip();
 syncing=false;
 useOnlineStore.getState().setSnapshot(snapshot);
}

function ensureMoveSubscription(){
 if(subscribed)return;
 subscribed=true;
 useGameStore.subscribe((state,previous)=>{
  const online=useOnlineStore.getState();
  if(syncing||!online.active||!online.connected||online.status!=='playing'||online.role!=='player'||!online.color)return;
  if(state.ply<=previous.ply||turn(previous)!==online.color)return;
  const move=state.moves[state.ply-1];
  if(!move||!socket||socket.readyState!==WebSocket.OPEN)return;
  socket.send(JSON.stringify({type:'move',from:move.from,to:move.to,promotion:move.promotion}));
 });
}

export function connectRoom(apiBase:string,roomId:string,name:string,token='',preferredColor?:'white'|'black'){
 ensureMoveSubscription();
 if(socket){try{socket.close(1000,'Switching room');}catch{}socket=null;}
 const base=apiBase.replace(/\/+$/,'').replace(/^http:/,'ws:').replace(/^https:/,'wss:');
 const query=new URLSearchParams({name});
 if(token)query.set('token',token);
 if(preferredColor)query.set('color',preferredColor);
 const ws=new WebSocket(base+'/api/rooms/'+encodeURIComponent(roomId)+'/ws?'+query.toString());
 socket=ws;
 useOnlineStore.getState().setSession({roomId,role:'spectator',color:null,token});
 useOnlineStore.getState().setConnected(false);
 ws.onopen=()=>useOnlineStore.getState().setConnected(true);
 ws.onmessage=(event)=>{
  let data:any;try{data=JSON.parse(String(event.data));}catch{return;}
  if(data.type==='welcome'){
   const nextToken=String(data.token||'');
   if(nextToken)try{sessionStorage.setItem('zeus-room-token:'+roomId,nextToken);}catch{}
   useOnlineStore.getState().setSession({roomId,role:data.role,color:data.color||null,token:nextToken});
   if(data.state)applySnapshot(data.state as RoomSnapshot);
   return;
  }
  if(data.type==='state'&&data.state){applySnapshot(data.state as RoomSnapshot);return;}
  if(data.type==='chat'&&data.message){useOnlineStore.getState().addChat(data.message);return;}
  if(data.type==='error')useOnlineStore.getState().setError(String(data.message||'خطأ في الغرفة.'));
 };
 ws.onerror=()=>useOnlineStore.getState().setError('تعذّر الاتصال بخادم المباراة.');
 ws.onclose=()=>{useOnlineStore.getState().setConnected(false);if(socket===ws)socket=null;};
 return ws;
}
export function sendRoomMessage(message:Record<string,unknown>){
 if(socket&&socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify(message));
 else useOnlineStore.getState().setError('الاتصال غير متاح حالياً.');
}
export function disconnectRoom(){
 if(socket){try{socket.close(1000,'Leaving room');}catch{}socket=null;}
 useOnlineStore.getState().clear();
}
export function currentRoomFen(){return currentFen(useGameStore.getState());}
