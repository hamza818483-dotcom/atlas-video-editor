export type TrackKind='video'|'audio'|'text'|'stock'|'graphic';
export interface Clip{id:string;track:TrackKind;title:string;start:number;duration:number;color:string;src?:string;text?:string;hero?:string}
export interface SubtitleStyle{small:string;hero:string;heroColor:string;gradient:boolean;scrimOpacity:number;size:number;entrance:string;sfx:boolean}
export interface Project{name:string;clips:Clip[];subtitle:SubtitleStyle;preset:string;layout:string;transition:string;musicVolume:number;sfxVolume:number}
