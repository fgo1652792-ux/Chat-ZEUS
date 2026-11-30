import { useEffect, useMemo, useState } from 'react';
import { annotatePgn } from '../../review/annotatePgn';
import { currentFen, useGameStore } from '../../store/gameStore';
import { defaultBase, discoverModels, PROVIDERS, streamChat, type ChatMessage, type ProviderName } from '../../ai/providers';
import styles from './AIChatPanel.module.css';

const KEY='zeus.chess.ai';
const DEFAULT_MODELS:Record<string,string[]> = {
  'OpenAI':['gpt-4.1-mini','gpt-4o-mini'],
  'Google Gemini':['gemini-2.5-flash'],
  'Anthropic Claude':['claude-3-5-haiku-latest'],
  'OpenRouter':['openai/gpt-4o-mini'],
  'DeepSeek':['deepseek-chat'],
  'Groq':['llama-3.3-70b-versatile'],
  'Mistral':['mistral-small-latest'],
  'Together AI':[],'Fireworks AI':[],'Cerebras':[],'Cloudflare Workers AI':[],'NVIDIA NIM':[],
  'Ollama':['qwen2.5:7b'],'vLLM':[],'Custom OpenAI-compatible':[]
};
type ChatLine={role:'assistant'|'user';text:string};
function loadSettings(){
  try{return JSON.parse(localStorage.getItem(KEY)||'{}') as {provider?:ProviderName;base?:string;key?:string;model?:string;saveKey?:boolean};}catch{return {};}
}
export function AIChatPanel(){
  const saved=useMemo(loadSettings,[]);
  const [provider,setProvider]=useState<ProviderName>(saved.provider||'OpenAI');
  const [base,setBase]=useState(saved.base||defaultBase(saved.provider||'OpenAI'));
  const [key,setKey]=useState(saved.key||'');
  const [model,setModel]=useState(saved.model||'gpt-4.1-mini');
  const [saveKey,setSaveKey]=useState(saved.saveKey||false);
  const [models,setModels]=useState<string[]>([]);
  const [loadingModels,setLoadingModels]=useState(false);
  const [busy,setBusy]=useState(false);
  const [input,setInput]=useState('');
  const [notice,setNotice]=useState('');
  const [lines,setLines]=useState<ChatLine[]>([{role:'assistant',text:'مرحباً! أنا مدربك الشطرنجي. أستطيع رؤية وضعية الرقعة وسجل النقلات الحاليين، وشرح الخطط والتكتيكات باللغة العربية.'}]);
  const game=useGameStore();
  const fen=currentFen(game);
  const pgn=annotatePgn(game.headers,game.startFen,game.moves.slice(0,game.ply));
  useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify({provider,base,key:saveKey?key:'',model,saveKey}));}catch{}},[provider,base,key,model,saveKey]);
  function chooseProvider(value:ProviderName){setProvider(value);setBase(defaultBase(value));setModels([]);setModel(DEFAULT_MODELS[value]?.[0]||'');}
  async function refreshModels(){
    setLoadingModels(true);setNotice('');
    try{const found=await discoverModels(provider,base,key);setModels(found);if(found.length&&!found.includes(model))setModel(found[0]);setNotice('تم العثور على '+found.length+' نموذجاً.');}
    catch(e){setNotice('فشل اكتشاف النماذج: '+(e instanceof Error?e.message:'خطأ اتصال'));}
    finally{setLoadingModels(false);}
  }
  async function send(){
    const question=input.trim();if(!question||busy)return;
    setInput('');setBusy(true);setNotice('');
    const userLine:ChatLine={role:'user',text:question};
    setLines(prev=>[...prev,userLine,{role:'assistant',text:''}]);
    const system='أنت مدرب شطرنج خبير وصبور، تشرح بالعربية المبسطة. المستخدم قد يكون مبتدئاً؛ عرّف المصطلحات عند ظهورها، واشرح الفكرة خطوة خطوة. لا تخترع تحليلاً ولا تدّع أن المحرك قال شيئاً لم يرسله. وضعية الرقعة الحالية FEN: '+fen+'. سجل المباراة PGN: '+(pgn||'لا توجد نقلات بعد')+'. اربط إجابتك بهذه الوضعية تحديداً.';
    const history:ChatMessage[]=[{role:'system',content:system},...lines.slice(1).map(m=>({role:m.role,content:m.text})),{role:'user',content:question}];
    try{
      await streamChat(provider,base,key,model,history,token=>setLines(prev=>prev.map((m,i)=>i===prev.length-1?{...m,text:m.text+token}:m)));
    }catch(e){
      const message='تعذّر الاتصال: '+(e instanceof Error?e.message:'خطأ غير معروف')+'. تحقق من عنوان API والمفتاح ودعم المزود للاتصال من المتصفح.';
      setLines(prev=>prev.map((m,i)=>i===prev.length-1?{...m,text:message}:m));
    }finally{setBusy(false);}
  }
  return <div className={styles.panel} dir="rtl">
    <header className={styles.header}><div><span className={styles.eyebrow}>ZEUS AI COACH</span><h2>مدربك الذكي</h2><p>مساعد يفهم وضعية الشطرنج الحالية.</p></div><span className={styles.live}><i/> متصل محلياً</span></header>
    <section className={styles.config}>
      <div className={styles.configHead}><b>إعداد المزود والنموذج</b><small>اختر خدمة الذكاء الاصطناعي التي تفضّلها</small></div>
      <div className={styles.fields}>
        <label>المزود<select value={provider} onChange={e=>chooseProvider(e.target.value as ProviderName)}>{PROVIDERS.map(p=><option key={p} value={p}>{p}</option>)}</select></label>
        <label>Base URL<input value={base} onChange={e=>setBase(e.target.value)} placeholder="https://api.example.com/v1"/></label>
        <label>مفتاح API<input type="password" value={key} onChange={e=>setKey(e.target.value)} placeholder="أدخل المفتاح"/></label>
        <label>النموذج<div className={styles.modelRow}><select value={model} onChange={e=>setModel(e.target.value)}>{(models.length?models:DEFAULT_MODELS[provider]||[]).map(m=><option key={m} value={m}>{m}{m.toLowerCase().includes(':free') ? ' · مجاني' : ''}</option>)}</select><button type="button" onClick={refreshModels} disabled={!key||loadingModels}>{loadingModels?'...':'اكتشاف'}</button></div></label>
      </div>
      <label className={styles.remember}><input type="checkbox" checked={saveKey} onChange={e=>setSaveKey(e.target.checked)}/> احفظ المفتاح على هذا الجهاز</label>
      {notice&&<p className={styles.notice} role="status">{notice}</p>}
    </section>
    <section className={styles.chat}>
      <div className={styles.chatTop}><b>المحادثة</b><span>FEN وPGN يُرسلان مع السؤال</span></div>
      <div className={styles.messages}>{lines.map((m,i)=><div key={i} className={m.role==='user'?styles.user:styles.assistant}><span>{m.role==='user'?'أنت':'المدرب'}</span><p>{m.text|| (busy&&i===lines.length-1?'يفكر ويكتب...':'')}</p></div>)}</div>
      <div className={styles.composer}><textarea value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();void send();}}} placeholder="اسأل عن النقلة الأخيرة أو خطتك أو أي مفهوم شطرنجي..." rows={2}/><button onClick={()=>void send()} disabled={busy||!input.trim()}>{busy?'...':'إرسال'}</button></div>
    </section>
  </div>;
}
