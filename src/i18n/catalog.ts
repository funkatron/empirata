// The message catalogs of each language. A language without its own catalog yet uses English.
import {NAMES_EN} from './en/names.js';
import {REPORTS_EN} from './en/reports.js';
import type {Locale} from './format.js';

export type ReportKey=keyof typeof REPORTS_EN;
export type NameKey=keyof typeof NAMES_EN;
export interface Catalog {
  reports:Readonly<Record<ReportKey,string>>;
  names:Readonly<Record<NameKey,string>>;
}
const EN:Catalog={reports:REPORTS_EN,names:NAMES_EN};
const CATALOGS:Partial<Record<Locale,Catalog>>={en:EN};
export function catalogFor(locale:Locale):Catalog {return CATALOGS[locale]??EN;}
