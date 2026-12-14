// The message catalogs of each language. A language without its own catalog yet uses English.
// docs/LOCALIZATION.md describes how to add one.
import {NAMES_EN} from './en/names.js';
import {PAGE_EN} from './en/page.js';
import {UI_EN} from './en/ui.js';
import {REPORTS_EN} from './en/reports.js';
import {NAMES_DE} from './de/names.js';
import {PAGE_DE} from './de/page.js';
import {UI_DE} from './de/ui.js';
import {REPORTS_DE} from './de/reports.js';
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
const DE:Catalog={reports:REPORTS_DE,names:NAMES_DE,page:PAGE_DE,ui:UI_DE};
const CATALOGS:Partial<Record<Locale,Catalog>>={en:EN,de:DE};
export function catalogFor(locale:Locale):Catalog {return CATALOGS[locale]??EN;}
/** A preview translation is a draft nobody fluent has reviewed yet; the Game menu says so. */
export const PREVIEW_LOCALES:ReadonlySet<Locale>=new Set<Locale>(['de']);
