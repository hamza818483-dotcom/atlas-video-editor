export type TrackKind='video'|'audio'|'text'|'stock'|'graphic';
export interface ClipTransform{opacity:number;scale:number;x:number;y:number;rotation:number}
export interface TransformKeyframe extends ClipTransform{at:number}
export type VisualEffect={id:'punch-zoom'|'blur-whip'|'warm-grade'|'light-leak'|'white-flash'|'background-blur';value:number}
export type ClipTransition={id:"hard-cut"|"light-leak"|"white-flash"|"blur-whip"|"punch-zoom"|"fade";duration:number}
export interface Clip{transitionIn?:ClipTransition;transform?:ClipTransform;keyframes?:TransformKeyframe[];effects?:VisualEffect[];fadeIn?:number;fadeOut?:number;audioRole?:'music'|'sfx';id:string;track:TrackKind;title:string;start:number;duration:number;color:string;src?:string;text?:string;hero?:string;mediaKind?:'video'|'audio'|'image';sourceOffset?:number;sourceDuration?:number;rate?:number;volume?:number;muted?:boolean;mediaKey?:string;textFont?:'Hind Siliguri'|'Inter';textSize?:number;textColor?:string;textGradient?:string;textShadow?:number;textPosition?:'bottom'|'lower-third'|'center'}
export interface SubtitleStyle{small:string;hero:string;heroColor:string;gradient:boolean;scrimOpacity:number;size:number;entrance:string;sfx:boolean}
export interface Project{name:string;clips:Clip[];subtitle:SubtitleStyle;preset:string;layout:string;transition:string;musicVolume:number;sfxVolume:number;duckMusic?:boolean}
