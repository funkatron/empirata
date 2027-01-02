/** Keeps the painted close-zoom symbols, and paints missing ones a few at a time so that the map stays smooth. */
import type {SymbolKind} from './symbol-parts.js';
import {paintSymbolPicture,type SymbolState} from './symbol-paint.js';

const SIZES=[64,128,256,512,1024] as const;
export type PictureSize=typeof SIZES[number];
/** All pictures together: 64 MB at 4 bytes a pixel. */
export const MAX_PICTURE_PIXELS=16_777_216;
/** How much larger than painted a picture may show before the next size is worth it. */
const MAX_ENLARGEMENT=1.25;

/** The size to paint for squares of `devicePx` device pixels. */
export function pictureSize(devicePx:number):PictureSize {
  return SIZES.find(size=>size*MAX_ENLARGEMENT>=devicePx)??1024;
}

export interface SymbolPictures {
  /** Call before the first `get` of a frame: what the last frame still wanted is forgotten. */
  beginFrame():void;
  /** The picture, or an older size of it until the new one is painted, or null. A missing size is queued. */
  get(kind:SymbolKind,ink:string,state:SymbolState,size:PictureSize):HTMLCanvasElement|null;
  /** Paints queued pictures until `ms` have passed, always at least one. True when it painted any. */
  work(ms:number):boolean;
  readonly pending:number;
  readonly count:number;
}

export function createSymbolPictures(paint=paintSymbolPicture):SymbolPictures {
  type Entry={picture:HTMLCanvasElement;size:PictureSize;frame:number};
  /** From the least to the most recently shown. */
  const kept=new Map<string,Entry>();
  const queue=new Map<string,()=>Entry>();
  let frame=0;
  function dropOldest():void {
    let pixels=0;
    for(const {size} of kept.values())pixels+=size*size;
    for(const [key,entry] of kept){
      if(pixels<=MAX_PICTURE_PIXELS||entry.frame===frame)return;
      kept.delete(key);pixels-=entry.size*entry.size;
    }
  }
  return {
    beginFrame(){frame++;queue.clear();},
    get(kind,ink,state,size){
      const key=`${kind}|${ink}|${state}`,entry=kept.get(key);
      if(entry?.size!==size)queue.set(key,()=>({picture:paint(kind,ink,state,size),size,frame}));
      if(!entry)return null;
      entry.frame=frame;
      kept.delete(key);kept.set(key,entry);
      return entry.picture;
    },
    work(ms){
      if(!queue.size)return false;
      const until=performance.now()+ms;
      for(const [key,make] of queue){
        queue.delete(key);
        const entry=make();
        kept.delete(key);kept.set(key,entry);
        dropOldest();
        if(performance.now()>=until)break;
      }
      return true;
    },
    get pending(){return queue.size;},
    get count(){return kept.size;},
  };
}
