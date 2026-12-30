import {DEFAULT_AUDIO_STYLE,dbToGain,normalizeAudioStyle,audioAt,type AudioStyle} from './audioStyle';
import type {Clip} from '../types';

/** Identical per-clip signal path for playback and MediaRecorder export. */
export class ClipAudioGraph {
 private source:MediaElementAudioSourceNode;
 private input:GainNode;
 private highpass:BiquadFilterNode;
 private low:BiquadFilterNode;
 private mid:BiquadFilterNode;
 private high:BiquadFilterNode;
 private compressor:DynamicsCompressorNode;
 private pan:StereoPannerNode;
 private output:GainNode;
 private rawStyle?:AudioStyle;
 private style=DEFAULT_AUDIO_STYLE;
 private configured=false;
 private targets=new Map<AudioParam,number>();
 constructor(private context:AudioContext,el:HTMLMediaElement,destination:AudioNode){
  this.input=context.createGain();this.highpass=context.createBiquadFilter();this.highpass.type='highpass';this.highpass.Q.value=.707;
  this.low=context.createBiquadFilter();this.low.type='lowshelf';this.low.frequency.value=180;
  this.mid=context.createBiquadFilter();this.mid.type='peaking';this.mid.frequency.value=1200;this.mid.Q.value=1;
  this.high=context.createBiquadFilter();this.high.type='highshelf';this.high.frequency.value=5000;
  this.compressor=context.createDynamicsCompressor();this.compressor.knee.value=12;
  this.pan=context.createStereoPanner();this.output=context.createGain();this.output.gain.value=0;
  this.source=context.createMediaElementSource(el);
  this.source.connect(this.input);this.low.connect(this.mid).connect(this.high);this.pan.connect(this.output).connect(destination);
  el.volume=1;el.muted=false;
 }
 private target(param:AudioParam,value:number){
  if(this.targets.get(param)===value)return;
  this.targets.set(param,value);param.setTargetAtTime(value,this.context.currentTime,.012);
 }
 update(clip:Clip,time:number,volume:number){
  if(!this.configured||this.rawStyle!==clip.audioStyle){
   const old=this.style,v=normalizeAudioStyle(clip.audioStyle);
   if(!this.configured||!!v.highpassHz!==!!old.highpassHz||v.compressor!==old.compressor){
    this.input.disconnect();this.highpass.disconnect();this.high.disconnect();this.compressor.disconnect();
    if(v.highpassHz)this.input.connect(this.highpass).connect(this.low);else this.input.connect(this.low);
    if(v.compressor)this.high.connect(this.compressor).connect(this.pan);else this.high.connect(this.pan);
   }
   this.target(this.low.gain,v.lowDb);this.target(this.mid.gain,v.midDb);this.target(this.high.gain,v.highDb);
   this.target(this.highpass.frequency,Math.max(10,v.highpassHz));this.target(this.compressor.threshold,v.thresholdDb);
   this.target(this.compressor.ratio,v.ratio);this.target(this.compressor.attack,v.attackMs/1000);this.target(this.compressor.release,v.releaseMs/1000);
   this.style=v;this.rawStyle=clip.audioStyle;this.configured=true;
  }
  this.target(this.pan.pan,audioAt(clip,time,this.style).pan);
  this.target(this.output.gain,volume*dbToGain(this.style.gainDb));
 }
 dispose(){for(const node of [this.source,this.input,this.highpass,this.low,this.mid,this.high,this.compressor,this.pan,this.output])node.disconnect()}
}
