import type { TimelineState } from './timeline/schema.ts';
export type TrackKind='video'|'audio'|'text'|'stock'|'graphic'|'effect'|'adjustment';
export interface Clip{id:string;track:TrackKind;title:string;start:number;duration:number;color:string;src?:string;text?:string;hero?:string;trackId?:string;startFrame?:number;durationFrames?:number;sourceInFrame?:number;sourceOutFrame?:number;sourceDurationFrames?:number;mediaId?:string;groupId?:string}
export interface SubtitleStyle{small:string;hero:string;heroColor:string;gradient:boolean;scrimOpacity:number;size:number;entrance:string;sfx:boolean}
export interface Project{schemaVersion?:number;timeline?:TimelineState;name:string;clips:Clip[];subtitle:SubtitleStyle;preset:string;layout:string;transition:string;musicVolume:number;sfxVolume:number}
