// The message catalogs of each language. A language without its own catalog yet uses English.
import {NAMES_EN} from './en/names.js';
import {PAGE_EN} from './en/page.js';
import {UI_EN} from './en/ui.js';
import {REPORTS_EN} from './en/reports.js';
import type {Locale} from './format.js';

export type ReportKey=keyof typeof REPORTS_EN;
export type NameKey=keyof typeof NAMES_EN;
export type PageKey=keyof typeof PAGE_EN;
export type UiKey=keyof typeof UI_EN;
export interface Catalog {
  reports:Readonly<Record<ReportKey,string>>;
  names:Readonly<Record<NameKey,string>>;
  page:Readonly<Record<PageKey,string>>;
  ui:Readonly<Record<UiKey,string>>;
}
const EN:Catalog={reports:REPORTS_EN,names:NAMES_EN,page:PAGE_EN,ui:UI_EN};
const CATALOGS:Partial<Record<Locale,Catalog>>={en:EN};
export function catalogFor(locale:Locale):Catalog {return CATALOGS[locale]??EN;}
