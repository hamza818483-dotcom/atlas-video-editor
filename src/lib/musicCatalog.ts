export type MusicMood='motivational'|'teaching'|'calm';
export interface MusicTrack{id:string;title:string;mood:MusicMood;bpm:number;key:string;duration:number;url:string;licence:string}
const BASE='https://pub-b4694b65380f466b92b1406ed375dc7b.r2.dev/music/';
const t=(file:string,title:string,mood:MusicMood,bpm:number,key:string):MusicTrack=>({id:file.replace('.mp3',''),title,mood,bpm,key,duration:90,url:BASE+file,licence:'ATLAS own procedural bed — rights-cleared, no attribution'});
export const MUSIC_CATALOG:MusicTrack[]=[
 t('bed_inspire_84_C.mp3','Inspire 84 · Motivation default','motivational',84,'C'),
 t('bed_inspire_92_D.mp3','Inspire 92 · Strong motivation','motivational',92,'D'),
 t('bed_inspire_76_G.mp3','Inspire 76 · Soft motivation','motivational',76,'G'),
 t('bed_upbeat_104_C.mp3','Upbeat 104 · Tips energetic','teaching',104,'C'),
 t('bed_upbeat_96_G.mp3','Upbeat 96 · Routine','teaching',96,'G'),
 t('bed_upbeat_112_D.mp3','Upbeat 112 · Fast hooks','teaching',112,'D'),
 t('bed_warm_72_Am.mp3','Warm 72 · Guideline','calm',72,'Am'),
 t('bed_warm_66_F.mp3','Warm 66 · Calm story','calm',66,'F'),
 t('bed_warm_78_C.mp3','Warm 78 · Light guideline','calm',78,'C'),
 t('bed_dramatic_58_Am.mp3','Dramatic 58 · Emotional','calm',58,'Am'),
 t('bed_dramatic_62_Dm.mp3','Dramatic 62 · Warning','calm',62,'Dm'),
 t('bed_dramatic_54_Gm.mp3','Dramatic 54 · Sad','calm',54,'Gm'),
 t('bed_emotional_dhoni_feel.mp3','Emotional Feel 70 · Own bed','calm',70,'—'),
];
