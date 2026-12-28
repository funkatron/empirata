// German text of the reports the engine writes (ICU MessageFormat). DRAFT: awaiting review by a native speaker.
// Translator notes:
// - {unit}, {ship}, {army}, {fighter}, {carrier}, {cargo}, {winner}, {loser} are unit names
//   such as "3. Panzergrenadierdivision (Blau)" or "BNS Fletcher (DD-1)": treat them as nouns
//   without an article. {city} and {objective} are city names. {type} is a unit type ("Armee").
// - Saved reports keep the language they were written in; only new reports use this catalog.
// - "ALG-AI-…" codes are internal references and stay as they are.
import type {ReportKey} from '../catalog.js';

export const REPORTS_DE={
  'lab.loaded':'Regellabor geladen. Kampf und Städteangriffe nach Handbuch sind aktiv; Fracht- und Autopilot-Befehle sind unfertig.',
  'lab.policy':'Computerstrategie: {policy, select, modern {Modern (experimentell, eingefroren)} other {Classic DOS · Computerstufe {grade}}} (ALG-AI-003). Der Classic-Modus wird schrittweise eingeführt; Lücken sind zu erwarten.',
  'lab.closeQuarters':'Nahkampf: Wähle eine blaue Einheit, dann einen angrenzenden Gegner oder eine goldene Stadt. Kampf und Eroberung folgen den Wahrscheinlichkeiten des Interstel-Handbuchs; Rot antwortet in der nächsten Runde nach denselben Regeln.',
  'lab.invasion':'KI-Invasion (Vorführung): Ein beladener roter Transporter nähert sich deinem blauen Inselaußenposten. Beende Runden, um Anfahrt und Landung zu verfolgen.',
  'lab.aiVsAi':'Labor KI gegen KI: Beide Seiten handeln selbstständig. Spiele Runden ab, um ein festgelegtes Gefecht zu beobachten.',
  'lab.cleanCampaign':'Leere Computerkampagne: je eine Stadt, keine Starteinheiten. Die Produktion beginnt im Zug jeder Seite. Laborgelände; die Platzierung des DOS-Originals ist nicht geprüft.',
  'lab.classicPass':'Classic-DOS-KI (Stufe {grade}): Durchlauf ALG-AI-002 Produktion + ALG-AI-001 Aktivierung.',
  'production.set':'Produktion in {city} auf {type} gesetzt; bisheriger Fortschritt verworfen.',
  'production.completed':'{city} hat {type} fertiggestellt: {unit}.',
  'production.overpopulated':'Die Welt ist überbevölkert. Die Produktion ruht vorübergehend.',
  'cargo.loaded':'{cargo} an Bord von {ship} geladen.',
  'cargo.ready':'{ship}: {count, plural, one {# eingeschiffte Einheit bereit} other {# eingeschiffte Einheiten bereit}} für einzelne Landebefehle.',
  'cargo.boarded':'{army} ist an Bord von {ship} gegangen ({aboard}/{capacity}).',
  'cargo.landed':'{army} ist von {ship} aus gelandet.',
  'cargo.lostOverCapacity':'{cargo} ging verloren, weil {ship} überladen war.',
  'cargo.unloadedInPort':'{cargo} im eigenen Hafen {city} entladen.',
  'fighter.landedAboard':'{fighter} ist auf {ship} gelandet und hat aufgetankt.',
  'fighter.launched':'{fighter} ist von {carrier} gestartet.',
  'fighter.noFuelAtLaunch':'{fighter} hatte nach dem Start keinen Treibstoff mehr.',
  'fighter.crashed':'{unit} hatte keinen Treibstoff mehr und ist abgestürzt.',
  'fighter.crashedAirborne':'{unit} hatte in der Luft keinen Treibstoff mehr und ist abgestürzt.',
  'fighter.lostOverCity':'{unit} ging über {city} verloren.',
  'repair.done':'{unit} hat im Hafen einen Schadenspunkt repariert.',
  'order.escortUnavailable':'{unit}: Geleitziel nicht verfügbar.',
  'order.noRoute':'{unit}: kein sicherer Weg; Dauerbefehl aufgehoben.',
  'order.contact':'{unit}: Feindkontakt erfordert Befehle von Hand.',
  'order.interrupted':'{unit}: Weg unterbrochen; Dauerbefehl aufgehoben.',
  'order.stoppedByUnit':'{unit} hat neben {enemy} angehalten. Beim Beenden des Zuges geht es weiter.',
  'order.stoppedByCity':'{unit} hat neben {city} angehalten. Beim Beenden des Zuges geht es weiter.',
  'order.stoppedForFuel':'{unit} hat mit {fuel} Treibstoff angehalten. Beim Beenden des Zuges geht der Flug weiter.',
  'order.woken':'{unit}: {order, select, sentry {Wache durch angrenzenden Feindkontakt geweckt.} patrol {Patrouille durch angrenzenden Feindkontakt unterbrochen.} other {Warten durch angrenzenden Feindkontakt beendet.}}',
  'combat.won':'{winner} hat {loser} besiegt{advanced, select, true { und ist vorgerückt} other {}}.',
  'combat.lost':'{loser} wurde im Kampf mit {winner} vernichtet.',
  'city.attackFailed':'{army} ging beim Angriff auf {city} verloren.',
  'city.repelled':'{city} hat eine angreifende Armee abgewehrt.',
  'city.captured':'{city} erobert. {army} bildet nun die ständige Besatzung. Produktion festlegen.',
  'city.lost':'{city} wurde von einer feindlichen Armee erobert.',
  'ai.objectivePaused':'{ship} hat das festgefahrene Ziel {objective} für 12 Runden ausgesetzt.',
  'ai.objectiveAssigned':'{ship} hat das Stadtziel {objective} erhalten.',
  'ai.objectiveCleared':'{ship} hat sein Stadtziel aufgegeben.',
  'ai.assembling':'{ship} sammelt sich für {objective}; Wartezeit höchstens 12 Runden.',
  'ai.blocked':'{ship} steckt bei ({x}, {y}) fest: kein erreichbares angrenzendes Meer und kein eigener Hafen.',
  'resign.offered':'Der Computer will aufgeben! Nimm an oder lehne ab, wenn du gefragt wirst.',
  'resign.accepted':'Du hast die Aufgabe angenommen. {cities, plural, one {# Stadt} other {# Städte}} und die übrigen Computertruppen ({units, plural, one {# Einheit} other {# Einheiten}}) scheiden aus dem Spiel aus.',
  'resign.announced':'{computer, select, blue {BLAU} red {ROT} other {GRÜN}} hat aufgegeben; {human, select, blue {BLAU} red {ROT} other {GRÜN}} übernimmt die Städte.',
  'resign.declined':'Du hast die Aufgabe abgelehnt. Der Computer kämpft weiter.',
} as const satisfies Record<ReportKey,string>;
