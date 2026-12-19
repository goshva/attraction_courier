import { Database } from "bun:sqlite";
import { rules } from "./processes";

export function open(path: string) {
  const db = new Database(path, { create: true, strict: true });
  db.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS pilots(
      id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, start TEXT NOT NULL, area TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS cohorts(
      id INTEGER PRIMARY KEY, pilot INTEGER NOT NULL REFERENCES pilots(id), first_shift TEXT NOT NULL,
      store TEXT NOT NULL, source TEXT NOT NULL, headcount INTEGER NOT NULL CHECK(headcount>0),
      UNIQUE(pilot,first_shift,store,source)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS tasks(
      id INTEGER PRIMARY KEY, pilot INTEGER NOT NULL REFERENCES pilots(id),
      cohort INTEGER REFERENCES cohorts(id), code TEXT NOT NULL, day INTEGER NOT NULL,
      planned TEXT NOT NULL, due TEXT NOT NULL, owner TEXT NOT NULL,
      title TEXT NOT NULL, criteria TEXT NOT NULL, created TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','blocked','done')),
      note TEXT NOT NULL DEFAULT '', CHECK(due>planned)
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS occurrence ON tasks(pilot,ifnull(cohort,0),code,day);
    CREATE INDEX IF NOT EXISTS queue ON tasks(status,due);
    CREATE TABLE IF NOT EXISTS history(
      id INTEGER PRIMARY KEY, task INTEGER NOT NULL REFERENCES tasks(id),
      changed TEXT NOT NULL, status TEXT NOT NULL, note TEXT NOT NULL
    ) STRICT;
  `);
  return db;
}

export function moscow(date = new Date()) {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone:"Europe/Moscow", year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"
  });
  return parts.format(date).replace(" ","T");
}

export function addDays(date: string, offset: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error("Укажите дату ГГГГ-ММ-ДД");
  const d = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0,10)!==date) throw Error("Некорректная дата");
  d.setUTCDate(d.getUTCDate()+offset);
  return d.toISOString().slice(0,10);
}

function required(value: string) {
  if (!value?.trim()) throw Error("Не заполнено обязательное поле");
  return value.trim();
}

export function createPilot(db: Database, name:string, start:string, area:string) {
  return db.run("INSERT INTO pilots(name,start,area) VALUES(?,?,?)",
    required(name), addDays(start,0), required(area)).lastInsertRowid;
}

export function cohort(db:Database, pilot:number, date:string, store:string, source:string, count:number, now=moscow()) {
  const p = db.query<{start:string},[number]>("SELECT start FROM pilots WHERE id=?").get(pilot);
  if (!p) throw Error("Пилот не найден");
  if (addDays(date,0)<p.start || date>addDays(p.start,13) || date>now.slice(0,10))
    throw Error("Нужна фактическая дата первой смены за дни 1–14 пилота");
  if (!Number.isSafeInteger(count) || count<1) throw Error("Нужно положительное целое число выходов");
  return db.run("INSERT INTO cohorts(pilot,first_shift,store,source,headcount) VALUES(?,?,?,?,?)",
    pilot,date,required(store),required(source),count).lastInsertRowid;
}

type Scope = { pilot:number; group_id:number|null; anchor:string };
export function tick(db:Database, now=moscow()) {
  const insert=db.prepare(`INSERT INTO tasks(pilot,cohort,code,day,planned,due,owner,title,criteria,created)
    VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`);
  const scopes=db.query<Scope,[]>(`SELECT id pilot,NULL group_id,start anchor FROM pilots
    UNION ALL SELECT pilot,id,first_shift FROM cohorts`);
  try {
    return db.transaction(()=>{
      let total=0;
      for (const item of scopes.all()) {
        const group=item.group_id!==null;
        for (const rule of rules) {
          if (group !== (rule.scope==="cohort")) continue;
          for (const day of rule.days) {
            const date=addDays(item.anchor,group ? day : day-1);
            const planned=date+"T"+rule.at;
            if (planned>now) break;
            total+=insert.run(item.pilot,item.group_id,rule.code,day,planned,date+"T"+rule.due,
              rule.owner,rule.title,rule.result,now).changes;
          }
        }
      }
      return total;
    }).immediate();
  } finally { insert.finalize(); scopes.finalize(); }
}

export function update(db:Database,id:number,status:string,note="",now=moscow()) {
  if (!["todo","doing","blocked","done"].includes(status)) throw Error("Статусы: todo, doing, blocked, done");
  if (status==="blocked"||status==="done") required(note);
  db.transaction(()=>{
    const changed=db.run("UPDATE tasks SET status=?,note=? WHERE id=? AND status!='done' AND (code NOT LIKE 'manual-%' OR planned<=?)",
      status,note.trim(),id,now);
    if (!changed.changes) throw Error("Задача не найдена или уже завершена");
    db.run("INSERT INTO history(task,changed,status,note) VALUES(?,?,?,?)",id,now,status,note.trim());
  }).immediate();
}

type QueueItem = {
  id:number; pilot:string; status:string; owner:string; title:string; day:number;
  due:string; overdue:string; area:string; source:string|null; note:string;
};
export function tasks(db:Database,filter="open",now=moscow()) {
  if (!["open","all","overdue","todo","doing","blocked","done"].includes(filter))
    throw Error("Неизвестный фильтр");
  return db.query<QueueItem,[string,string,string,string,string,string,string]>(`SELECT t.id,p.name AS pilot,t.status,t.owner,t.title,t.day,t.due,
    CASE WHEN t.due<? AND t.status!='done' THEN 'Да' ELSE '' END AS overdue,
    coalesce(c.store,p.area) AS area,c.source,t.note
    FROM tasks t JOIN pilots p ON p.id=t.pilot LEFT JOIN cohorts c ON c.id=t.cohort
    WHERE (t.code NOT LIKE 'manual-%' OR t.planned<=?) AND (?='all' OR (?='open' AND t.status!='done') OR t.status=?
       OR (?='overdue' AND t.status!='done' AND t.due<?))
    ORDER BY t.due,t.id`).all(now,now,filter,filter,filter,filter,now);
}
