// Message formatting for every language: ICU MessageFormat through FormatJS.
// Catalogs are flat maps from a descriptive key to an ICU message; see docs/LOCALIZATION.md.
import {IntlMessageFormat} from 'intl-messageformat';

export type Locale='en'|'de';
export const SUPPORTED_LOCALES:readonly Locale[]=['en','de'];
/** A value a message can show. Booleans become `true`/`false` for `select`. */
export type MessageValue=string|number|boolean;

const compiled=new Map<string,IntlMessageFormat>();
/** Format `message` (ICU syntax) for `locale` with named `values`. Compiled messages are cached. */
export function formatMessage(locale:Locale,message:string,values:Readonly<Record<string,MessageValue>>={}):string {
  const cacheKey=`${locale}\u0000${message}`;
  let format=compiled.get(cacheKey);
  if(!format){format=new IntlMessageFormat(message,locale,undefined,{ignoreTag:true});compiled.set(cacheKey,format);}
  const args:Record<string,string|number>={};
  for(const [name,value] of Object.entries(values))args[name]=typeof value==='boolean'?String(value):value;
  return String(format.format(args));
}
