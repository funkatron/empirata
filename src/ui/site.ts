// The webpage at the site root (public/index.html): its text in the interface language, and a switch to the
// other language. The choice is the same one the game's menu keeps, so the game opens in it too.
import {translatePage} from './text.js';
import {LOCALE_STORAGE_KEY,uiLocale} from './locale.js';
import type {Locale} from '../i18n/format.js';

/** The language the switch offers: the one the page is not in. */
export function otherLocale(locale:Locale):Locale {return locale==='de'?'en':'de';}

translatePage();
const button=document.getElementById('siteLanguage');
if(button){
  const other=otherLocale(uiLocale());
  button.lang=other;
  button.addEventListener('click',()=>{
    try{localStorage.setItem(LOCALE_STORAGE_KEY,other);}catch{/* storage blocked: the page stays as it is */return;}
    location.reload();
  });
}
