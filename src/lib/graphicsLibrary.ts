// Recovered animation vocabulary from saved skills (animation-*, gsap-*, framer-motion-*) + CutMaster scene types.
export interface GraphicItem{id:string;title:string;bn:string;category:string;kind:'card'|'icon'|'animation';glyph?:string;anim:string;sfx:string;layout?:string}
const card=(id:string,title:string,bn:string,anim='pop',sfx='pop'):GraphicItem=>({id,title,bn,category:'Cards · কার্ড',kind:'card',anim,sfx});
export const CARDS:GraphicItem[]=[
 card('info','Info Card','তথ্য কার্ড'),card('number','Number Card','সংখ্যা কার্ড','pop','ding'),card('steps','Steps Card','ধাপ কার্ড','stagger','tick'),
 card('chart','Chart Card','চার্ট কার্ড','draw','rising'),card('list','List Card','তালিকা কার্ড','stagger','tick'),card('ticket','Ticket Card','টিকেট কার্ড','slide','pop'),
 card('right-wrong','Right / Wrong','সঠিক / ভুল','pop','ding/buzz'),card('switch','Switch Card','সুইচ কার্ড','slide','click'),
 card('message','Message Card','মেসেজ কার্ড','pop','pop'),card('fullscreen','Fullscreen Card','ফুলস্ক্রিন কার্ড','wipe','whoosh'),
 card('cream','Cream Card','ক্রিম কার্ড','slide','pop'),card('orange-pill','Orange Pill','কমলা পিল','bounce','pop'),
 card('subject','Subject Cards','বিষয় কার্ড','stagger','tick'),card('counter','Counter','কাউন্টার','draw','tick'),
 card('progress-dots','Progress Dots','প্রগ্রেস ডট','pulse','tick'),card('ring','Progress Ring','প্রগ্রেস রিং','draw','ding'),
 card('lower-third','Lower Third','নিচের নাম','slide','whoosh'),card('quote','Quote Card','উক্তি কার্ড','fade','soft pop'),
];
const iconCats:[string,string,string[]][]=[
 ['Medical · মেডিকেল','medical',['✚','♥','⚕','◉','✦','⬢','◐','✜','♡','⬣','◍','✧']],
 ['Study · পড়া','study',['▣','▤','✎','☰','▦','◧','✒','▥','☷','▧','✐','▩']],
 ['Exam · পরীক্ষা','exam',['✓','✗','?','!','★','⬤','◔','%','+','−']],
 ['Social · সোশ্যাল','social',['▶','●','▲','◆','■','⬟','◈','⬠','◬','⬡']],
 ['Arrows · তীর','arrows',['→','←','↑','↓','↗','↘','↙','↖','⇒','⇑']],
 ['Check/Cross · ঠিক-ভুল','check',['✓','✔','✗','✘','○','●','◐','◑']],
];
export const ICONS:GraphicItem[]=iconCats.flatMap(([cat,key,glyphs])=>glyphs.map((g,i)=>({
 id:`icon-${key}-${i+1}`,title:`${cat.split(' ')[0]} Icon ${i+1}`,bn:cat,category:cat,kind:'icon' as const,glyph:g,anim:'icon-pop',sfx:'pop'})));
export const ANIMATIONS:GraphicItem[]=['pop','wipe','blur-zoom','slide','stagger','bounce','draw','pulse','fade-rise','letter-stagger','card-wipe','zoom-punch','rotate-in','flip','elastic','typewriter']
 .map(a=>({id:'anim-'+a,title:a,bn:'অ্যানিমেশন',category:'Animations · অ্যানিমেশন',kind:'animation' as const,anim:a,sfx:a.includes('wipe')||a.includes('zoom')?'whoosh':'pop'}));
export const GRAPHICS_LIBRARY=[...CARDS,...ICONS,...ANIMATIONS];
