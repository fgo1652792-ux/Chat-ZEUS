import { useUiStore } from '../../store/uiStore';
import styles from './CommunityPanel.module.css';
export function CommunityPanel(){
 const setTab=useUiStore(s=>s.setActiveTab);
 return <div className={styles.panel} dir="rtl">
  <span className={styles.eyebrow}>ZEUS CHESS COMMUNITY</span><h2>المجتمع والمنافسة</h2>
  <p>ابدأ بتحدي صديقك في غرفة خاصة، أو تابع المباريات المباشرة. ستُضاف ملفات اللاعبين والتصنيفات والبطولات إلى هذا القسم ضمن توسعة المجتمع.</p>
  <div className={styles.grid}>
   <button onClick={()=>setTab('friend')}><b>♟</b><strong>غرفة خاصة</strong><small>أنشئ مباراة وشارك رابط الدعوة</small></button>
   <button onClick={()=>setTab('live')}><b>◉</b><strong>المباريات المباشرة</strong><small>استكشف المباريات الحية المتاحة</small></button>
   <button onClick={()=>setTab('puzzles')}><b>✣</b><strong>تحديات يومية</strong><small>تدرّب وارفع مستواك</small></button>
   <button onClick={()=>setTab('review')}><b>⌁</b><strong>راجع مبارياتك</strong><small>حوّل أخطاءك إلى فرص للتعلم</small></button>
  </div>
 </div>;
}
