export interface UserProfile {
 id:string;username:string;displayName:string;bio:string;avatarSeed:string;rating:number;
 gamesPlayed:number;wins:number;draws:number;losses:number;createdAt:string;
}
export interface StoredProfile {token:string;profile:UserProfile}
const STORAGE_KEY='zeus.profile.v1';
export function readStoredProfile():StoredProfile|null{
 try{const value=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null') as StoredProfile|null;return value?.token&&value.profile?value:null;}catch{return null;}
}
export function saveStoredProfile(value:StoredProfile){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(value));}catch{}}
export function clearStoredProfile(){try{localStorage.removeItem(STORAGE_KEY);}catch{}}
export async function ensureProfile(apiBase:string,displayName='لاعب زيوس'):Promise<StoredProfile>{
 const saved=readStoredProfile();
 const base=apiBase.replace(/\/+$/,'');
 const response=await fetch(base+'/api/profile',{
  method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({token:saved?.token||'',displayName})
 });
 const data=await response.json();
 if(!response.ok||!data.profile||!data.token)throw new Error(data.error||'تعذّر إنشاء الملف الشخصي.');
 const value:StoredProfile={token:data.token,profile:data.profile as UserProfile};
 saveStoredProfile(value);return value;
}
export async function profileFetch<T=any>(apiBase:string,path:string,init:RequestInit={}):Promise<T>{
 const saved=readStoredProfile();
 const headers=new Headers(init.headers||{});
 headers.set('content-type','application/json');
 if(saved?.token)headers.set('authorization','Bearer '+saved.token);
 const response=await fetch(apiBase.replace(/\/+$/,'')+path,{...init,headers});
 const data=await response.json();
 if(!response.ok)throw new Error(data.error||'تعذّر تنفيذ الطلب.');
 return data as T;
}

export async function restoreProfile(apiBase:string,token:string):Promise<StoredProfile>{
 const response=await fetch(apiBase.replace(/\/+$/,'')+'/api/profile/me',{headers:{authorization:'Bearer '+token}});
 const data=await response.json();
 if(!response.ok||!data.profile)throw new Error(data.error||'مفتاح الملف الشخصي غير صالح.');
 const value:StoredProfile={token,profile:data.profile as UserProfile};saveStoredProfile(value);return value;
}
