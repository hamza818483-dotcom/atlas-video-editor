import type {TextStyle,TextMotion} from './lib/textMotion';
import type {AudioStyle} from './lib/audioStyle';
import type {LayerStyle} from './lib/layerStyle';
import type { TimelineState } from './timeline/schema.ts';
import type { CaptionCue } from './auto/captions.ts';
export type { CaptionCue };
export type TrackKind='video'|'audio'|'text'|'stock'|'graphic'|'effect'|'adjustment';
export interface ClipTransform{opacity:number;scale:number;x:number;y:number;rotation:number}
export type KeyframeEasing="linear"|"hold"|"ease-in"|"ease-out"|"ease-in-out"|"cubic-bezier";
export interface TransformKeyframe extends ClipTransform{at:number;easing?:KeyframeEasing;bezier?:[number,number,number,number]}
export type VisualEffect={id:'punch-zoom'|'blur-whip'|'warm-grade'|'light-leak'|'white-flash'|'background-blur'|'blur'|'sharpen'|'vignette'|'grain'|'glow';value:number}
export type ClipTransition={id:"hard-cut"|"light-leak"|"white-flash"|"blur-whip"|"punch-zoom"|"fade"|"wipe"|"wipe-up"|"slide"|"slide-up"|"iris"|"zoom-out";duration:number}
export interface Clip{textStyle?:TextStyle;textMotion?:TextMotion;audioStyle?:AudioStyle;layerStyle?:LayerStyle;transitionIn?:ClipTransition;transform?:ClipTransform;keyframes?:TransformKeyframe[];effects?:VisualEffect[];fadeIn?:number;fadeOut?:number;audioRole?:'music'|'sfx';id:string;track:TrackKind;title:string;start:number;duration:number;color:string;src?:string;text?:string;hero?:string;mediaKind?:'video'|'audio'|'image';sourceOffset?:number;sourceDuration?:number;rate?:number;volume?:number;muted?:boolean;mediaKey?:string;trackId?:string;startFrame?:number;durationFrames?:number;sourceInFrame?:number;sourceOutFrame?:number;sourceDurationFrames?:number;mediaId?:string;captionSourceId?:string;groupId?:string;compound?:{children:Clip[]};renderTrackIds?:string[];textFont?:'Hind Siliguri'|'Inter';textSize?:number;textColor?:string;textGradient?:string;textShadow?:number;textPosition?:'bottom'|'lower-third'|'center';sfx?:string}
export interface SubtitleStyle{small:string;hero:string;heroColor:string;gradient:boolean;scrimOpacity:number;size:number;entrance:string;sfx:boolean}
export interface Project{schemaVersion?:number;timeline?:TimelineState;name:string;clips:Clip[];subtitle:SubtitleStyle;preset:string;layout:string;transition:string;musicVolume:number;sfxVolume:number;duckMusic?:boolean;cues?:CaptionCue[];cueSource?:string;compare?:boolean}
