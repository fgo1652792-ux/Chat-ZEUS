import { useEffect, useState } from 'react';
import styles from './ThemeStudio.module.css';
type Theme = {bg:string;surface:string;header:string;sidebar:string;border:string;text:string;muted:string;accent:string;icon:string;boardLight:string;boardDark:string;opacity:number;blur:number};
const DEFAULT:Theme={bg:'#050505',surface:'#151515',header:'#0b0b0b',sidebar:'#101010',border:'#363636',text:'#f7f7f7',muted:'#999999',accent:'#ffffff',icon:'#ffffff',boardLight:'#e8e3d9',boardDark:'#77736c',opacity:78,blur:22};
const PRESETS:Record<string,Theme>={
 Obsidian:DEFAULT,
 Graphite:{...DEFAULT,bg:'#111318',surface:'#20232a',border:'#414650',accent:'#d6dce7',muted:'#aab1bf'},
 Emerald:{...DEFAULT,bg:'#06100d',surface:'#102019',border:'#294638',accent:'#b8e4cc',muted:'#91ad9e',boardDark:'#315b48'},
 Midnight:{...DEFAULT,bg:'#090b18',surface:'#171a2b',border:'#343956',accent:'#c9ccff',muted:'#9da2c2',boardDark:'#454b72'},
 Ivory:{...DEFAULT,bg:'#e9e7e1',surface:'#ffffff',border:'#d2cec4',text:'#171717',muted:'#686868',accent:'#202020',boardLight:'#f2eee4',boardDark:'#77736c',opacity:94,blur:12}
};
const KEY='zeus.theme.tokens';
function load():Theme{try{return {...DEFAULT,...JSON.parse(localStorage.getItem(KEY)||'{}')};}catch{return DEFAULT;}}
function contrast(hex:string){const h=hex.replace('#','');const n=parseInt(h,16);const r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255;const linear=(v:number)=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);return .2126*linear(r)+.7152*linear(g)+.0722*linear(b)>.48?'#050505':'#ffffff';}
function rgba(hex:string,alpha:number){const h=hex.replace('#','');const n=parseInt(h,16);return 'rgba('+((n>>16)&255)+','+((n>>8)&255)+','+(n&255)+','+alpha+')';}
function apply(t:Theme){
 const root=document.documentElement;
 root.setAttribute('data-theme',t.bg==='#e9e7e1'?'light':'dark');
 root.style.setProperty('--bg',t.bg);
 root.style.setProperty('--surface',rgba(t.surface,t.opacity/100));
 root.style.setProperty('--header-bg',rgba(t.header,t.opacity/100));
 root.style.setProperty('--sidebar-bg',rgba(t.sidebar,t.opacity/100));
 root.style.setProperty('--surface-2',rgba(t.surface,Math.min(1,t.opacity/100+.08)));
 root.style.setProperty('--border',rgba(t.border,.68));
 root.style.setProperty('--border-strong',t.border);
 root.style.setProperty('--text',t.text);
 root.style.setProperty('--text-muted',t.muted);
 root.style.setProperty('--accent',t.accent);
 root.style.setProperty('--icon-color',t.icon);
 root.style.setProperty('--accent-contrast',contrast(t.accent));
 root.style.setProperty('--accent-ink',t.accent);
 root.style.setProperty('--accent-soft',rgba(t.accent,.12));
 root.style.setProperty('--focus',t.accent);
 root.style.setProperty('--board-light',t.boardLight);
 root.style.setProperty('--board-dark',t.boardDark);
 root.style.setProperty('--glass-blur',t.blur+'px');
 root.style.setProperty('--shadow','0 16px 45px rgba(0,0,0,.34)');
}
export function ThemeStudio(){
 const [theme,setTheme]=useState<Theme>(load);
 useEffect(()=>{apply(theme);try{localStorage.setItem(KEY,JSON.stringify(theme));}catch{}},[theme]);
 type ColorKey='bg'|'surface'|'header'|'sidebar'|'border'|'text'|'muted'|'accent'|'icon'|'boardLight'|'boardDark';
 const colors:[ColorKey,string][]=[
  ['bg','الخلفية العامة'],['surface','البطاقات والزجاج'],['header','خلفية الشريط العلوي'],['sidebar','خلفية اللوحة الجانبية'],['border','الحدود والفواصل'],
  ['text','النصوص'],['muted','النصوص الثانوية'],['accent','لون الأزرار والتأكيد'],['icon','لون الأيقونات'],
  ['boardLight','مربعات الرقعة الفاتحة'],['boardDark','مربعات الرقعة الداكنة']
 ];
 function set<K extends keyof Theme>(key:K,value:Theme[K]){setTheme(t=>({...t,[key]:value}));}
 return <section className={styles.studio} dir="rtl">
  <div className={styles.head}><div><span>ZEUS APPEARANCE STUDIO</span><h3>استوديو المظهر الزجاجي</h3><p>خصص ألوان كل جزء ودرجة شفافية الزجاج.</p></div><button onClick={()=>setTheme(DEFAULT)}>استعادة الافتراضي</button></div>
  <div className={styles.presets}>{Object.entries(PRESETS).map(([name,value])=><button key={name} onClick={()=>setTheme(value)} className={styles.preset}><i style={{background:value.bg,borderColor:value.border}}/><span>{name}</span></button>)}</div>
  <div className={styles.colors}>{colors.map(([key,label])=><label key={key}><span>{label}</span><input type="color" value={theme[key] as string} onChange={e=>setTheme(t=>({...t,[key]:e.target.value}))}/></label>)}</div>
  <div className={styles.sliders}><label>شفافية الزجاج <b>{theme.opacity}%</b><input type="range" min="25" max="100" value={theme.opacity} onChange={e=>set('opacity',Number(e.target.value))}/></label><label>ضبابية الزجاج <b>{theme.blur}px</b><input type="range" min="0" max="40" value={theme.blur} onChange={e=>set('blur',Number(e.target.value))}/></label></div>
 </section>;
}
