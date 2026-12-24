// Match reports by what happened (the report code) and to whom (the ids in its arguments), not by English wording.
// Every report carries both (src/engine/reports.ts); the wording belongs to the catalog and may change.

/** Whether a report names the unit or city with this id in any argument. */
export const names=(event,id)=>Object.values(event.args??{}).some(arg=>arg!==null&&typeof arg==='object'&&(arg.unit?.id===id||arg.city===id));

/** A test for one report: its code is one of `codes` (a code, or a list of them), and it names every id given. */
export const reportOf=(codes,...ids)=>event=>[codes].flat().includes(event.code)&&ids.every(id=>names(event,id));

/** A finished unit of this type (`production.completed`). */
export const completed=type=>event=>event.code==='production.completed'&&event.args.type?.type===type;
