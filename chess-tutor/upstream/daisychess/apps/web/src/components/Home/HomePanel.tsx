import { useUiStore, type TabId } from '../../store/uiStore';
import { useGameStore } from '../../store/gameStore';
import styles from './HomePanel.module.css';

const CARDS: {id:TabId;title:string;description:string;icon:string;featured?:boolean}[] = [
  {id:'play',title:'العب ضد Stockfish',description:'خصم قوي بمستويات متعددة، حتى دون اتصال بالإنترنت.',icon:'♞',featured:true},
  {id:'friend',title:'العب مع صديق',description:'أنشئ غرفة خاصة وشارك رابط المباراة.',icon:'♟'},
  {id:'live',title:'المباريات المباشرة',description:'تابع مبارياتك واتصل بمنصات الشطرنج.',icon:'◉'},
  {id:'puzzles',title:'الألغاز التكتيكية',description:'تدرّب على اكتشاف النقلات الحاسمة.',icon:'✣'},
  {id:'review',title:'مراجعة المباريات',description:'اكتشف أخطاءك وتعلّم من كل مباراة.',icon:'⌁'},
  {id:'openings',title:'الافتتاحيات',description:'تدرّب على الخطط والنقلات الافتتاحية.',icon:'⌘'},
  {id:'endgames',title:'النهايات',description:'أتقن النهايات والدراسات العملية.',icon:'♔'},
  {id:'ai',title:'مدرب الذكاء الاصطناعي',description:'ناقش وضعية الرقعة مع النموذج الذي تختاره.',icon:'✧'},
  {id:'community',title:'المجتمع والبطولات',description:'تصنيفات وأندية وطلبات صداقة.',icon:'♙'},
  {id:'profile',title:'ملف اللاعب',description:'تصنيفك ونتائجك ومبارياتك المحفوظة.',icon:'◉'},
];
const STATS = [{value:'19',label:'Stockfish'},{value:'∞',label:'أوضاع تدريب'},{value:'100%',label:'مفتوح المصدر'}];

export function HomePanel() {
  const setTab=useUiStore(s=>s.setActiveTab);
  const moves=useGameStore(s=>s.moves.length);
  const go=(id:TabId)=>setTab(id);
  return <div className={styles.home} dir="rtl">
    <section className={styles.hero}>
      <div className={styles.heroCopy}>
        <span className={styles.kicker}><i/> عالم الشطرنج الخاص بك</span>
        <h2>خطّط بعمق.<br/><span>العب بلا حدود.</span></h2>
        <p>من أول نقلة إلى التحليل الاحترافي، اجمع اللعب والتعلّم والذكاء الاصطناعي في مساحة واحدة صُممت لعشّاق الشطرنج.</p>
        <div className={styles.actions}>
          <button className={styles.primary} onClick={()=>go('play')}><span>♞</span> ابدأ مباراة</button>
          <button className={styles.secondary} onClick={()=>go('friend')}>تحدَّ صديقاً <span>←</span></button>
        </div>
      </div>
      <div className={styles.heroVisual} aria-hidden="true">
        <div className={styles.ring}/><div className={styles.ringTwo}/>
        <div className={styles.queen}>♛</div>
        <div className={styles.floatingPiece}>♞</div>
        <div className={styles.visualLabel}>ZEUS CHESS · THINK AHEAD</div>
      </div>
    </section>
    <div className={styles.stats}>{STATS.map(s=><div key={s.label}><b>{s.value}</b><span>{s.label}</span></div>)}</div>
    <div className={styles.sectionHead}><div><span className={styles.kicker}>اختر طريقتك</span><h3>ابدأ من هنا</h3></div><span className={styles.hint}>كل أدواتك في مكان واحد</span></div>
    <section className={styles.cards}>
      {CARDS.map(card=><button key={card.id} className={card.featured?styles.cardFeatured:styles.card} onClick={()=>go(card.id)}>
        <span className={styles.cardIcon}>{card.icon}</span><span className={styles.cardTitle}>{card.title}</span><span className={styles.cardDesc}>{card.description}</span><span className={styles.cardArrow}>←</span>
      </button>)}
    </section>
    <section className={styles.bottomGrid}>
      <div className={styles.continue}>
        <div><span className={styles.kicker}>تابع لعبك</span><h3>آخر وضعية</h3><p>{moves ? 'لديك '+moves+' نقلة في المباراة الحالية.' : 'ابدأ مباراة جديدة أو استورد ملف PGN للمتابعة.'}</p></div>
        <button onClick={()=>go('moves')}>افتح الرقعة <span>←</span></button>
      </div>
      <div className={styles.aiCard}>
        <span className={styles.aiMark}>✧</span><div><b>مدربك الذكي ينتظرك</b><p>اربط OpenAI أو Gemini أو أي مزود متوافق، واسأل عن خطتك القادمة.</p></div><button onClick={()=>go('ai')}>افتح المدرب</button>
      </div>
    </section>
    <footer className={styles.footer}><span>ZEUS CHESS</span><span>لعبة شطرنج مفتوحة، قابلة للتخصيص، ومصممة لتكبر معك.</span></footer>
  </div>;
}
