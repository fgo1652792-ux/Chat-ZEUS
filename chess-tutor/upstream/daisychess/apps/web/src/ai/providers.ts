export type ProviderName =
  | 'OpenAI' | 'Google Gemini' | 'Anthropic Claude' | 'OpenRouter' | 'DeepSeek' | 'Groq'
  | 'Mistral' | 'Together AI' | 'Fireworks AI' | 'Cerebras' | 'Cloudflare Workers AI'
  | 'NVIDIA NIM' | 'Ollama' | 'vLLM' | 'Custom OpenAI-compatible';
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export const PROVIDERS: ProviderName[] = [
  'OpenAI','Google Gemini','Anthropic Claude','OpenRouter','DeepSeek','Groq','Mistral',
  'Together AI','Fireworks AI','Cerebras','Cloudflare Workers AI','NVIDIA NIM','Ollama','vLLM',
  'Custom OpenAI-compatible'
];
const BASES: Record<ProviderName,string> = {
  'OpenAI':'https://api.openai.com/v1',
  'Google Gemini':'https://generativelanguage.googleapis.com/v1beta',
  'Anthropic Claude':'https://api.anthropic.com',
  'OpenRouter':'https://openrouter.ai/api/v1',
  'DeepSeek':'https://api.deepseek.com/v1',
  'Groq':'https://api.groq.com/openai/v1',
  'Mistral':'https://api.mistral.ai/v1',
  'Together AI':'https://api.together.xyz/v1',
  'Fireworks AI':'https://api.fireworks.ai/inference/v1',
  'Cerebras':'https://api.cerebras.ai/v1',
  'Cloudflare Workers AI':'',
  'NVIDIA NIM':'https://integrate.api.nvidia.com/v1',
  'Ollama':'http://localhost:11434/v1',
  'vLLM':'http://localhost:8000/v1',
  'Custom OpenAI-compatible':''
};
export function defaultBase(provider: ProviderName): string { return BASES[provider] || ''; }
function baseUrl(value:string){return value.trim().replace(/\/+$/,'');}
async function responseOrError(response:Response):Promise<Response>{
  if(response.ok)return response;
  let detail='';
  try{const data=await response.json();detail=data.error?.message||data.message||JSON.stringify(data);}catch{}
  throw new Error('HTTP '+response.status+(detail?': '+detail:''));
}
async function proxyProviderRequest(targetUrl:string,method:'GET'|'POST',key:string,body?:unknown):Promise<Response>{
 const response=await fetch(window.location.origin+'/api/ai/proxy',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:targetUrl,method,apiKey:key,body})});
 return await responseOrError(response);
}
export async function discoverModels(provider:ProviderName,base:string,key:string):Promise<string[]>{
  if(!key&&!['Ollama','vLLM'].includes(provider))throw new Error('أدخل مفتاح API أولاً.');
  const url=baseUrl(base||defaultBase(provider));
  if(provider==='Google Gemini'){
    const r=await responseOrError(await fetch(url+'/models?key='+encodeURIComponent(key)));
    const d=await r.json() as {models?:{name:string;supportedGenerationMethods?:string[]}[]};
    return (d.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace(/^models\//,''));
  }
  if(provider==='Anthropic Claude'){
    const r=await responseOrError(await fetch(url+'/v1/models',{headers:{'x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'}}));
    const d=await r.json() as {data?:{id:string}[]};
    return (d.data||[]).map(m=>m.id);
  }
  let r:Response;
  try{r=await responseOrError(await fetch(url+'/models',{headers:{authorization:'Bearer '+key}}));}
  catch(error){if(error instanceof TypeError)r=await proxyProviderRequest(url+'/models','GET',key);else throw error;}
  const d=await r.json() as {data?:({id?:string;name?:string}|string)[];models?:({id?:string;name?:string}|string)[]};
  return (d.data||d.models||[]).map(m=>typeof m==='string'?m:m.id||m.name||'').filter(Boolean);
}
async function readSSE(response:Response,onToken:(token:string)=>void){
  const reader=response.body?.getReader();if(!reader)throw new Error('المتصفح لا يدعم بث الاستجابة.');
  const decoder=new TextDecoder();let buffer='';
  while(true){
    const {value,done}=await reader.read();if(done)break;
    buffer+=decoder.decode(value,{stream:true});
    const lines=buffer.split(/\r?\n/);buffer=lines.pop()||'';
    for(const line of lines){
      if(!line.startsWith('data:'))continue;
      const data=line.slice(5).trim();if(!data||data==='[DONE]')continue;
      try{const json=JSON.parse(data);const token=json.choices?.[0]?.delta?.content;if(typeof token==='string'&&token)onToken(token);}catch{}
    }
  }
}
export async function streamChat(provider:ProviderName,base:string,key:string,model:string,messages:ChatMessage[],onToken:(token:string)=>void):Promise<void>{
  if(!key&&!['Ollama','vLLM'].includes(provider))throw new Error('أدخل مفتاح المزود في إعدادات المدرب.');
  if(!model)throw new Error('اختر نموذجاً أولاً.');
  const url=baseUrl(base||defaultBase(provider));
  if(provider==='Google Gemini'){
    const system=messages.find(m=>m.role==='system')?.content||'';
    const history=messages.filter(m=>m.role!=='system').map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]}));
    const r=await responseOrError(await fetch(url+'/models/'+encodeURIComponent(model)+':streamGenerateContent?alt=sse&key='+encodeURIComponent(key),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:history,generationConfig:{temperature:.35}})}));
    const reader=r.body?.getReader();if(!reader)throw new Error('المتصفح لا يدعم بث الرد.');
    const decoder=new TextDecoder();let buffer='';
    while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const lines=buffer.split(/\r?\n/);buffer=lines.pop()||'';for(const line of lines){if(!line.startsWith('data:'))continue;try{const d=JSON.parse(line.slice(5));for(const part of d.candidates?.[0]?.content?.parts||[])if(part.text)onToken(part.text);}catch{}}}
    return;
  }
  if(provider==='Anthropic Claude'){
    const system=messages.find(m=>m.role==='system')?.content||'';
    const history=messages.filter(m=>m.role!=='system').map(m=>({role:m.role,content:m.content}));
    const r=await responseOrError(await fetch(url+'/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify({model,max_tokens:1800,system,messages:history,stream:true})}));
    const reader=r.body?.getReader();if(!reader)throw new Error('المتصفح لا يدعم بث الرد.');
    const decoder=new TextDecoder();let buffer='';
    while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const lines=buffer.split(/\r?\n/);buffer=lines.pop()||'';for(const line of lines){if(!line.startsWith('data:'))continue;try{const d=JSON.parse(line.slice(5));if(d.type==='content_block_delta'&&d.delta?.text)onToken(d.delta.text);}catch{}}}
    return;
  }
  if(!url)throw new Error('أدخل Base URL لهذا المزود.');
  const body={model,messages,stream:true,temperature:.35};
  let r:Response;
  try{r=await responseOrError(await fetch(url+'/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify(body)}));}
  catch(error){if(error instanceof TypeError)r=await proxyProviderRequest(url+'/chat/completions','POST',key,body);else throw error;}
  await readSSE(r,onToken);
}
