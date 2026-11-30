const DEFAULT_BASES = {
  "OpenAI":"https://api.openai.com/v1",
  "Google Gemini":"https://generativelanguage.googleapis.com/v1beta",
  "Anthropic Claude":"https://api.anthropic.com",
  "OpenRouter":"https://openrouter.ai/api/v1",
  "DeepSeek":"https://api.deepseek.com/v1",
  "Groq":"https://api.groq.com/openai/v1",
  "Mistral":"https://api.mistral.ai/v1",
  "Together AI":"https://api.together.xyz/v1",
  "Fireworks AI":"https://api.fireworks.ai/inference/v1",
  "Cerebras":"https://api.cerebras.ai/v1",
  "Cloudflare Workers AI":"",
  "NVIDIA NIM":"https://integrate.api.nvidia.com/v1",
  "Ollama":"http://localhost:11434/v1",
  "vLLM":"http://localhost:8000/v1",
  "Custom OpenAI-compatible":""
};
export function defaultBase(provider) { return DEFAULT_BASES[provider] ?? ""; }
function cleanBase(base) { return String(base || "").trim().replace(/\/+$/,""); }
function authHeaders(key) { return { "content-type":"application/json", "authorization":"Bearer "+key }; }
async function checked(response) {
  if (!response.ok) {
    let detail="";
    try { const data=await response.json(); detail=data.error?.message||data.message||JSON.stringify(data); } catch {}
    throw new Error("HTTP "+response.status+(detail?": "+detail:""));
  }
  return response;
}
async function readSSE(response,onToken) {
  const reader=response.body?.getReader();
  if(!reader) throw new Error("المتصفح لم يوفّر بث الاستجابة.");
  const decoder=new TextDecoder();
  let buffer="";
  while(true) {
    const {value,done}=await reader.read();
    if(done) break;
    buffer+=decoder.decode(value,{stream:true});
    const lines=buffer.split(/\r?\n/);
    buffer=lines.pop()||"";
    for(const line of lines) {
      if(!line.startsWith("data:")) continue;
      const data=line.slice(5).trim();
      if(!data||data==="[DONE]") continue;
      try {
        const json=JSON.parse(data);
        const token=json.choices?.[0]?.delta?.content;
        if(typeof token==="string"&&token) onToken(token);
      } catch {}
    }
  }
}
export async function discoverModels({provider,baseUrl,key}) {
  const base=cleanBase(baseUrl||defaultBase(provider));
  if(!key) throw new Error("أدخل مفتاح API أولاً.");
  if(provider==="Google Gemini") {
    const response=await checked(await fetch(base+"/models?key="+encodeURIComponent(key)));
    const data=await response.json();
    return (data.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes("generateContent")).map(m=>m.name.replace(/^models\//,""));
  }
  if(provider==="Anthropic Claude") {
    const response=await checked(await fetch(base+"/v1/models",{headers:{"x-api-key":key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"}}));
    const data=await response.json();
    return (data.data||[]).map(m=>m.id);
  }
  const response=await checked(await fetch(base+"/models",{headers:authHeaders(key)}));
  const data=await response.json();
  return (data.data||data.models||[]).map(m=>typeof m==="string"?m:m.id||m.name).filter(Boolean);
}
export async function streamChat({provider,baseUrl,key,model,messages,onToken}) {
  if(!key) throw new Error("أدخل مفتاح API في مركز الذكاء الاصطناعي.");
  const base=cleanBase(baseUrl||defaultBase(provider));
  if(!model) throw new Error("اختر نموذجاً قبل إرسال الرسالة.");
  if(provider==="Google Gemini") {
    const system=messages.find(m=>m.role==="system")?.content||"";
    const history=messages.filter(m=>m.role!=="system").map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]}));
    const response=await checked(await fetch(base+"/models/"+encodeURIComponent(model)+":streamGenerateContent?alt=sse&key="+encodeURIComponent(key),{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:history,generationConfig:{temperature:0.35}})
    }));
    const reader=response.body?.getReader(); if(!reader) throw new Error("لا يدعم هذا المتصفح بث الرد.");
    const decoder=new TextDecoder(); let buffer="";
    while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const lines=buffer.split(/\r?\n/);buffer=lines.pop()||"";for(const line of lines){if(!line.startsWith("data:"))continue;try{const d=JSON.parse(line.slice(5));for(const p of d.candidates?.[0]?.content?.parts||[])if(p.text)onToken(p.text);}catch{}}}
    return;
  }
  if(provider==="Anthropic Claude") {
    const system=messages.find(m=>m.role==="system")?.content||"";
    const history=messages.filter(m=>m.role!=="system").map(m=>({role:m.role,content:m.content}));
    const response=await checked(await fetch(base+"/v1/messages",{
      method:"POST",
      headers:{"content-type":"application/json","x-api-key":key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},
      body:JSON.stringify({model,max_tokens:1800,system,messages:history,stream:true})
    }));
    const reader=response.body?.getReader();if(!reader)throw new Error("لا يدعم هذا المتصفح بث الرد.");
    const decoder=new TextDecoder();let buffer="";
    while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const lines=buffer.split(/\r?\n/);buffer=lines.pop()||"";for(const line of lines){if(!line.startsWith("data:"))continue;try{const d=JSON.parse(line.slice(5));if(d.type==="content_block_delta"&&d.delta?.text)onToken(d.delta.text);}catch{}}}
    return;
  }
  const response=await checked(await fetch(base+"/chat/completions",{
    method:"POST",headers:authHeaders(key),
    body:JSON.stringify({model,messages,stream:true,temperature:0.35})
  }));
  await readSSE(response,onToken);
}
