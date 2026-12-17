// Game sounds. Each cue is a short synthesized stand-in that a recording can replace by name.
import {CUES,type Cue} from './sound-cues.js';

const ENABLED_KEY='empirata.sound.enabled',VOLUME_KEY='empirata.sound.volume';
/** On and quiet the first time; the player's choice is kept after that. */
export const DEFAULT_VOLUME=30;

/**
 * Recordings, by cue. An entry is a URL or a data URL of an audio file; a cue without one plays its stand-in.
 * To swap in a recording, add it here: nothing else changes.
 */
export const RECORDINGS:Partial<Record<Cue,string>>={
  combat:'sounds/combat.mp3',combatWon:'sounds/combat-won.mp3',combatLost:'sounds/combat-lost.mp3',
  cityCaptured:'sounds/city-captured.mp3',cityLost:'sounds/city-lost.mp3',unitBuilt:'sounds/unit-built.mp3',
  turnStart:'sounds/turn-start.mp3',victory:'sounds/victory.mp3',defeat:'sounds/defeat.mp3',
};

type Settings={enabled:boolean;volume:number};
function stored():Settings {
  try{
    const enabled=localStorage.getItem(ENABLED_KEY),volume=Number(localStorage.getItem(VOLUME_KEY)??DEFAULT_VOLUME);
    return {enabled:enabled!=='off',volume:Number.isFinite(volume)?Math.min(100,Math.max(0,volume)):DEFAULT_VOLUME};
  }catch{return {enabled:true,volume:DEFAULT_VOLUME};}
}
let settings=stored();
export function soundSettings():Settings {return {...settings};}
export function setSoundSettings(next:Partial<Settings>):void {
  settings={...settings,...next};
  try{localStorage.setItem(ENABLED_KEY,settings.enabled?'on':'off');localStorage.setItem(VOLUME_KEY,String(settings.volume));}catch{/* storage unavailable: the choice lasts for this visit */}
  if(master)master.gain.value=gainFor(settings.volume);
}
/** Slider position to loudness: squared, so the low end of the slider is usable. */
const gainFor=(volume:number):number=>(volume/100)**2;

let context:AudioContext|null=null,master:GainNode|null=null,noise:AudioBuffer|null=null;
const buffers=new Map<Cue,AudioBuffer>();
/** The recording still sounding for each cue, so a repeat replaces it instead of stacking on its tail. */
const sounding=new Map<Cue,{source:AudioBufferSourceNode;gain:GainNode}>();
/** When the last scheduled sound ends, in the audio clock. Sounds queue after it instead of piling up. */
let busyUntil=0;
/** How far ahead sounds may queue. Past this, new ones are dropped: during fast play the ear cannot follow more. */
const MAX_QUEUE_SECONDS=0.6;

/**
 * The events a browser lets a page start sound from. Safari counts the end of a tap (touchend, pointerup, click)
 * and a key press, but not a finger touching down: waking sound only on pointerdown leaves it silent on iPad and
 * iPhone. The others are listened to as well so every browser gets its chance.
 */
export const SOUND_GESTURES=['pointerdown','pointerup','touchend','click','keydown'] as const;
/**
 * Browsers allow sound only after the player has touched the page. Call once at start-up: the first gesture
 * creates the audio context, and later ones wake it whenever the browser has put it to sleep (Safari reports
 * "interrupted" after a call or when the page was in the background, as well as "suspended").
 */
export function unlockSoundOnFirstGesture():void {
  const unlock=():void=>{
    const audio=ensureContext();
    if(audio&&audio.state!=='running'&&audio.state!=='closed')void audio.resume().catch(()=>{/* stays silent until the next gesture */});
  };
  for(const type of SOUND_GESTURES)window.addEventListener(type,unlock,{capture:true,passive:true});
}
function ensureContext():AudioContext|null {
  if(context)return context;
  const Audio=window.AudioContext??(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!Audio)return null;
  try{
    context=new Audio();
    master=context.createGain();master.gain.value=gainFor(settings.volume);master.connect(context.destination);
    const length=context.sampleRate;noise=context.createBuffer(1,length,context.sampleRate);
    const data=noise.getChannelData(0);
    // A fixed pattern, not Math.random: the same bursts every visit.
    let seed=0x2545f491;
    for(let index=0;index<length;index++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;data[index]=((seed>>>0)/0x80000000)-1;}
    for(const cue of CUES){
      const url=RECORDINGS[cue];
      // Addressed from this script, not from the page: the published page sits one folder above its files.
      if(url)void fetch(new URL(`../${url}`,import.meta.url)).then(response=>response.arrayBuffer()).then(bytes=>context!.decodeAudioData(bytes)).then(buffer=>{buffers.set(cue,buffer);}).catch(()=>{/* the stand-in plays */});
    }
  }catch{context=null;master=null;}
  return context;
}

/** Play these cues one after another. Silent when sound is off, before the first tap, or when too much is queued. */
export function playCues(cues:readonly Cue[]):void {
  // While the browser holds sound asleep its clock stands still, so queued sounds would pile up and play in a
  // burst later. Drop them instead: they belong to moments that have passed.
  if(!settings.enabled||settings.volume===0||!context||!master||context.state!=='running')return;
  for(const cue of cues){
    const now=context.currentTime,start=Math.max(now+0.01,busyUntil);
    if(start-now>MAX_QUEUE_SECONDS)return;
    busyUntil=start+play(cue,start)+0.04;
  }
}
/** Schedule one cue at `at`; returns how long it lasts. */
function play(cue:Cue,at:number):number {
  const recording=buffers.get(cue);
  if(recording){
    const source=context!.createBufferSource(),gain=context!.createGain();
    source.buffer=recording;gain.gain.setValueAtTime(1,at);source.connect(gain).connect(master!);source.start(at);
    // Some recordings ring for seconds. When the same sound comes again, fade the earlier one out quickly.
    const earlier=sounding.get(cue);
    if(earlier){earlier.gain.gain.setValueAtTime(1,at);earlier.gain.gain.exponentialRampToValueAtTime(0.001,at+0.12);earlier.source.stop(at+0.14);}
    sounding.set(cue,{source,gain});
    // A long recording does not hold the queue: the next sound may overlap its tail.
    return Math.min(recording.duration,0.5);
  }
  return STAND_INS[cue](at);
}

/** A burst of filtered noise: the body of shots, blasts and drums. */
function burst(at:number,seconds:number,frequency:number,type:BiquadFilterType,level:number,sweepTo?:number):void {
  const audio=context!,source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
  source.buffer=noise;source.loop=true;
  filter.type=type;filter.frequency.setValueAtTime(frequency,at);
  if(sweepTo)filter.frequency.exponentialRampToValueAtTime(sweepTo,at+seconds);
  gain.gain.setValueAtTime(level,at);gain.gain.exponentialRampToValueAtTime(0.001,at+seconds);
  source.connect(filter).connect(gain).connect(master!);
  source.start(at,(at*7919)%0.9);source.stop(at+seconds+0.02);
}
/** A pitched note with a soft start and a decay; `glideTo` bends it. */
function tone(at:number,seconds:number,frequency:number,type:OscillatorType,level:number,glideTo?:number):void {
  const audio=context!,oscillator=audio.createOscillator(),filter=audio.createBiquadFilter(),gain=audio.createGain();
  oscillator.type=type;oscillator.frequency.setValueAtTime(frequency,at);
  if(glideTo)oscillator.frequency.exponentialRampToValueAtTime(glideTo,at+seconds);
  filter.type='lowpass';filter.frequency.value=Math.max(900,frequency*4);
  gain.gain.setValueAtTime(0.001,at);gain.gain.exponentialRampToValueAtTime(level,at+0.015);gain.gain.exponentialRampToValueAtTime(0.001,at+seconds);
  oscillator.connect(filter).connect(gain).connect(master!);
  oscillator.start(at);oscillator.stop(at+seconds+0.02);
}
const shot=(at:number):void=>{burst(at,0.09,1800,'bandpass',0.9);tone(at,0.08,140,'sine',0.7,60);};
const blast=(at:number,seconds:number):void=>{burst(at,seconds,900,'lowpass',1,90);tone(at,seconds*0.8,90,'sine',0.9,35);};
const clank=(at:number):void=>{tone(at,0.16,1240,'triangle',0.5);tone(at,0.12,2090,'sine',0.3);burst(at,0.03,3500,'highpass',0.4);};
const horn=(at:number,seconds:number,frequency:number):void=>{tone(at,seconds,frequency,'sawtooth',0.35);tone(at,seconds,frequency*1.5,'sawtooth',0.15);};
const drum=(at:number):void=>{burst(at,0.07,2400,'highpass',0.5);tone(at,0.07,190,'sine',0.5,120);};

/** Stand-in sounds, each returning its length in seconds. They aim at what is happening: shots, blasts, hammers, horns. */
const STAND_INS:Record<Cue,(at:number)=>number>={
  // A short exchange of fire.
  combat:at=>{shot(at);shot(at+0.11);shot(at+0.26);return 0.36;},
  // Fire, then the hit that ends it.
  combatWon:at=>{shot(at);shot(at+0.1);blast(at+0.2,0.28);return 0.5;},
  // One heavy blast that rolls away.
  combatLost:at=>{blast(at,0.55);burst(at+0.05,0.5,300,'lowpass',0.6,60);return 0.6;},
  // A drum roll into a rising horn call.
  cityCaptured:at=>{for(let beat=0;beat<4;beat++)drum(at+beat*0.06);horn(at+0.26,0.16,392);horn(at+0.42,0.3,523);return 0.74;},
  // A falling horn over a distant rumble.
  cityLost:at=>{horn(at,0.25,330);horn(at+0.25,0.4,247);burst(at,0.6,200,'lowpass',0.5,60);return 0.66;},
  // Two hammer strikes on metal.
  unitBuilt:at=>{clank(at);clank(at+0.17);return 0.34;},
  // A two-note bugle call.
  turnStart:at=>{horn(at,0.12,440);horn(at+0.13,0.22,587);return 0.36;},
  // A short fanfare.
  victory:at=>{horn(at,0.14,392);horn(at+0.15,0.14,523);horn(at+0.3,0.14,659);horn(at+0.45,0.45,784);return 0.92;},
  // Three slow falling notes.
  defeat:at=>{horn(at,0.3,330);horn(at+0.3,0.3,277);horn(at+0.6,0.55,220);return 1.16;},
};
