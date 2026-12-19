// Interface text from the message catalog, in the interface language (locale.ts).
import {catalogFor,type PageKey,type UiKey} from '../i18n/catalog.js';
import {formatMessage,type MessageValue} from '../i18n/format.js';
import {uiLocale} from './locale.js';

/** The interface message `key`, with named `values`. */
export function t(key:UiKey,values:Readonly<Record<string,MessageValue>>={}):string {
  const locale=uiLocale();
  return formatMessage(locale,catalogFor(locale).ui[key],values);
}

/** An id such as `ai-vs-ai` as an ICU select key (`aiVsAi`): select keys cannot contain hyphens. */
export function selectKey(id:string):string {
  return id.replace(/-([a-z])/g,(_,letter:string)=>letter.toUpperCase());
}

/** The page message `key` (public/play/index.html, or the webpage public/index.html). */
function pageText(key:string):string|null {
  const locale=uiLocale(),page=catalogFor(locale).page;
  return Object.hasOwn(page,key)?formatMessage(locale,page[key as PageKey]):null;
}

/**
 * Put the page text in the interface language. An element marked data-i18n gets its own
 * text node replaced (icons and child elements stay); data-i18n-attr lists
 * `attribute=key` pairs. Unknown keys leave the English in the page.
 */
export function translatePage(root:ParentNode=document):void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach(element=>{
    const value=pageText(element.dataset.i18n!);
    const node=Array.from(element.childNodes).find(child=>child.nodeType===Node.TEXT_NODE&&child.textContent!.trim());
    if(value===null||!node)return;
    const original=node.textContent!;
    node.textContent=original.match(/^\s*/)![0]+value+original.match(/\s*$/)![0];
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-attr]').forEach(element=>{
    for(const pair of element.dataset.i18nAttr!.split(',')){
      const [attribute,key]=pair.split('=');
      const value=key?pageText(key):null;
      if(attribute&&value!==null)element.setAttribute(attribute,value);
    }
  });
  document.documentElement.lang=uiLocale();
}
