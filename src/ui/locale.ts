// The language the interface is shown in: the player's choice in the Game menu (kept in
// localStorage), else the browser's preferred languages, else English.
import {SUPPORTED_LOCALES,type Locale} from '../i18n/format.js';

export const LOCALE_STORAGE_KEY='empirata.locale';
/** What the Game menu offers: a fixed language, or `auto` to follow the browser. */
export type LocaleChoice=Locale|'auto';

function isLocale(value:unknown):value is Locale {return SUPPORTED_LOCALES.includes(value as Locale);}

/** The supported language a tag such as `de-AT` asks for, if any. */
export function localeForTag(tag:string):Locale|null {
  const primary=tag.toLowerCase().split('-')[0];
  return isLocale(primary)?primary:null;
}

/** The first supported language in `tags`, in the order the browser prefers them; English otherwise. */
export function browserLocale(tags:readonly string[]):Locale {
  for(const tag of tags){const locale=localeForTag(tag);if(locale)return locale;}
  return 'en';
}

/** The stored choice; `auto` when nothing (or nothing valid) is stored or storage is blocked. */
export function storedLocaleChoice():LocaleChoice {
  try {
    const value=globalThis.localStorage?.getItem(LOCALE_STORAGE_KEY);
    return isLocale(value)?value:'auto';
  } catch {return 'auto';}
}

function preferredTags():readonly string[] {
  // Outside a page (Node tests and tools) the machine's own language must not change the text.
  const nav=globalThis.navigator;
  if(!nav||typeof document==='undefined')return [];
  return nav.languages?.length?nav.languages:nav.language?[nav.language]:[];
}

let current:Locale|null=null;
/** The interface language for this page load. It does not change until the page reloads. */
export function uiLocale():Locale {
  if(current)return current;
  const choice=storedLocaleChoice();
  current=choice==='auto'?browserLocale(preferredTags()):choice;
  return current;
}

/** Store `choice` for the next page load. Returns false when storage is blocked. */
export function storeLocaleChoice(choice:LocaleChoice):boolean {
  try {
    if(choice==='auto')globalThis.localStorage.removeItem(LOCALE_STORAGE_KEY);
    else globalThis.localStorage.setItem(LOCALE_STORAGE_KEY,choice);
    return true;
  } catch {return false;}
}
