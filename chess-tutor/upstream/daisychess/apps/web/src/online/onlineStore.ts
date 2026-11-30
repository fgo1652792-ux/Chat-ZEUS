import { create } from 'zustand';
import { turn, useGameStore, type Orientation } from '../store/gameStore';

export interface RoomSnapshot {
  roomId:string;tournamentId?:string|null;status:'waiting'|'playing'|'finished';fen:string;pgn:string;
  players:{white:{name:string;connected:boolean}|null;black:{name:string;connected:boolean}|null};
  clocks:{whiteMs:number;blackMs:number};baseMs:number;incrementMs:number;
  result:{winner:'white'|'black'|null;reason:string}|null;drawOffer:'white'|'black'|null;
  chat:{name:string;text:string;at:number}[];lastMove:{from:string;to:string;san:string;color:string}|null;
  turn:'white'|'black';moves:number;clockServerTime:number;
}
interface OnlineState {
  active:boolean;connected:boolean;roomId:string|null;tournamentId:string|null;color:Orientation|null;role:'player'|'spectator'|null;
  token:string;status:'idle'|'waiting'|'playing'|'finished';players:RoomSnapshot['players'];
  clocks:RoomSnapshot['clocks'];baseMs:number;turn:'white'|'black';clockReceivedAt:number;result:RoomSnapshot['result'];drawOffer:RoomSnapshot['drawOffer'];
  chat:RoomSnapshot['chat'];error:string;
  setSession:(v:{roomId:string;role:'player'|'spectator';color:Orientation|null;token:string})=>void;
  setConnected:(v:boolean)=>void;setSnapshot:(v:RoomSnapshot)=>void;addChat:(v:RoomSnapshot['chat'][number])=>void;
  setError:(v:string)=>void;clear:()=>void;
}
const initial=()=>({active:false,connected:false,roomId:null,tournamentId:null,color:null,role:null,token:'',status:'idle' as const,players:{white:null,black:null},clocks:{whiteMs:0,blackMs:0},baseMs:0,turn:'white',clockReceivedAt:0,result:null,drawOffer:null,chat:[],error:''});
export const useOnlineStore=create<OnlineState>()((set)=>({
 ...initial(),
 setSession:(v)=>set({active:true,roomId:v.roomId,role:v.role,color:v.color,token:v.token,error:''}),
 setConnected:(connected)=>set({connected}),
 setSnapshot:(v)=>set({active:true,roomId:v.roomId,tournamentId:v.tournamentId||null,status:v.status,players:v.players,clocks:v.clocks,baseMs:v.baseMs,turn:v.turn,clockReceivedAt:Date.now(),result:v.result,drawOffer:v.drawOffer,chat:v.chat||[]}),
 addChat:(message)=>set(s=>({chat:[...s.chat,message].slice(-40)})),
 setError:(error)=>set({error}),
 clear:()=>set(initial())
}));
export function useOnlineMovableColor():Orientation|null|undefined{
 const active=useOnlineStore(s=>s.active);
 const connected=useOnlineStore(s=>s.connected);
 const color=useOnlineStore(s=>s.color);
 const status=useOnlineStore(s=>s.status);
 const state=useGameStore();
 if(!active)return undefined;
 if(!connected||status!=='playing'||!color||turn(state)!==color)return null;
 return color;
}
