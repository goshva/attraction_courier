import {open, tick, createPilot, cohort, moscow, update, addDays} from "./store";
import {rules} from "./processes";
import catalog from "./catalog.json";
import type {Database} from "bun:sqlite";

export function connect(path:string, demo=false){
  const db=open(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS media(
      pilot INTEGER REFERENCES pilots(id), tag TEXT, price REAL NOT NULL, qty INTEGER NOT NULL,
      leads REAL NOT NULL, spent REAL DEFAULT 0, replies INTEGER DEFAULT 0,
      duplicates INTEGER DEFAULT 0, note TEXT DEFAULT '', PRIMARY KEY(pilot,tag)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS settings(
      pilot INTEGER PRIMARY KEY REFERENCES pilots(id), labor REAL DEFAULT 60000,
      services REAL DEFAULT 2274.6, reserve REAL DEFAULT 10, margin REAL DEFAULT 10000,
      duplicates REAL DEFAULT 15, conversion REAL DEFAULT 10, retention REAL DEFAULT 70
    ) STRICT;`);
  if(demo&&!db.query("SELECT id FROM pilots LIMIT 1").get()){
    const now=moscow();
    db.transaction(()=>{
      createPilot(db,"Москва · Юг",addDays(now.slice(0,10),-1),"Чертаново и Бутово");
      tick(db,now);
      const items=db.query<{id:number},[]>("SELECT id FROM tasks ORDER BY due").all();
      items.slice(0,8).forEach(({id})=>update(db,id,"done","Демо: проверено командой"));
      for (const [i,status] of [[8,"doing"],[9,"blocked"],[10,"doing"]] as const)
        update(db,items[i].id,status,status==="blocked"?"Ожидаем сверку с ДС":"В работе");
    }).immediate();
  }
  return db;
}

function text(x:unknown,max=1000){
  if(typeof x!=="string"||!x.trim()||x.length>max) throw Error("Проверьте заполнение текстовых полей");
  return x.trim();
}
function numeric(x:unknown,max=1e8,int=false){
  if(typeof x!=="number"||!Number.isFinite(x)||x<0||x>max||(int&&!Number.isInteger(x)))
    throw Error("Проверьте числовые значения");
  return x;
}
function ensure(db:Database,id:number){
  if(!db.query("SELECT id FROM pilots WHERE id=?").get(id))throw Error("Пилот не найден");
  if(!db.query("SELECT pilot FROM settings WHERE pilot=?").get(id)){
    db.transaction(()=>{
      db.run("INSERT OR IGNORE INTO settings(pilot) VALUES(?)",id);
      for(const m of catalog)db.run("INSERT OR IGNORE INTO media(pilot,tag,price,qty,leads) VALUES(?,?,?,?,?)",id,m.tag,m.price,m.qty,m.leads);
    }).immediate();
  }
}
export function state(db:Database,id:number){
  ensure(db,id);
  const now=moscow();
  tick(db,now);
  const pilot=db.query<{start:string},[number]>("SELECT * FROM pilots WHERE id=?").get(id)!;
  const groups=db.query<{id:number,first_shift:string,store:string,source:string},[number]>("SELECT * FROM cohorts WHERE pilot=?").all(id);
  const tasks=db.query(`SELECT t.*,c.store,c.source FROM tasks t LEFT JOIN cohorts c ON t.cohort=c.id
     WHERE t.pilot=? AND t.planned<=? ORDER BY due`).all(id,now);
  const future=db.query(`SELECT title,owner,code,planned,due,criteria,day,'future' status
    FROM tasks WHERE pilot=? AND planned>?`).all(id,now);
  for(const rule of rules){
    const scopes=rule.scope==="pilot"?[null]:groups;
    for(const group of scopes)for(const day of rule.days){
      const date=group?addDays(group.first_shift,day):addDays(pilot.start,day-1);
      const planned=date+"T"+rule.at;
      if(planned>now)future.push({planned,due:date+"T"+rule.due,title:rule.title,criteria:rule.result,owner:rule.owner,code:rule.code,status:"future",day,store:group?.store,source:group?.source});
    }
  }
  const media=db.query<{tag:string},[number]>("SELECT * FROM media WHERE pilot=?").all(id);
  return {now,pilot,groups,tasks,future,rules,settings:db.query("SELECT * FROM settings WHERE pilot=?").get(id),
    media:catalog.map(m=>({...m,description:m.note,...media.find(x=>x.tag===m.tag)}))};
}
export function change(db:Database,id:number,action:string,b:any){
  if(action==="new")return Number(createPilot(db,text(b.name,70),text(b.start,10),text(b.area,100)));
  ensure(db,id);
  const now=moscow();
  switch(action){
    case "status":{
      if(!db.query("SELECT id FROM tasks WHERE id=? AND pilot=?").get(b.id,id)) throw Error("Задача не найдена");
      update(db,b.id,b.status,b.note?text(b.note):"");break;
    }
    case "task":{
      const due=text(b.due,16);
      if(!/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(due)||due<=now)
        throw Error("Укажите будущий срок по Москве");
      addDays(due.slice(0,10),0);
      const interval=Number(b.interval||0);
      const count=interval?numeric(b.repeat,90,true):1;
      if(![0,1,7].includes(interval)||count<1)throw Error("Проверьте периодичность");
      const code="manual-"+crypto.randomUUID();
      for(let i=0;i<count;i++){
        const deadline=addDays(due.slice(0,10),i*interval)+due.slice(10);
        const planned=i===0?now:addDays(deadline.slice(0,10),-1)+"T"+deadline.slice(11);
        db.run(`INSERT INTO tasks(pilot,code,day,planned,due,owner,title,criteria,created)
          VALUES(?,?,?,?,?,?,?,?,?)`,id,code,interval?i+1:0,planned,deadline,text(b.owner,60),text(b.title,150),text(b.criteria),now);
      }
      break;
    }
    case "cohort":
      cohort(db,id,text(b.date,10),text(b.store,100),text(b.source,100),b.count);break;
    case "settings":
      db.run("UPDATE settings SET labor=?,services=?,reserve=?,margin=?,duplicates=?,conversion=?,retention=? WHERE pilot=?",
        numeric(b.labor),numeric(b.services),numeric(b.reserve,100),numeric(b.margin),numeric(b.duplicates,100),numeric(b.conversion,100),numeric(b.retention,100),id);
      break;
    case "media":{
      if(!catalog.some(m=>m.tag===b.tag))throw Error("Площадка не найдена");
      const qty=numeric(b.qty,10000,true);
      if(qty&&["job_2","job_6","job_7","job_4","job_10"].includes(b.tag)){
        const options=["job_4","job_10"].includes(b.tag)?["job_4","job_10"]:["job_2","job_6","job_7"];
        if(options.some(tag=>tag!==b.tag&&db.query("SELECT 1 FROM media WHERE pilot=? AND tag=? AND qty>0").get(id,tag)))
          throw Error("Сначала отключите другой тариф этой площадки");
      }
      db.run(`UPDATE media SET price=?,qty=?,leads=?,spent=?,replies=?,duplicates=?,note=? WHERE pilot=? AND tag=?`,
        numeric(b.price),qty,numeric(b.leads),numeric(b.spent),numeric(b.replies,1e6,true),
        numeric(b.duplicates,b.replies,true),b.note?text(b.note):"",id,b.tag);
      break;
    }
    default:throw Error("Неизвестное действие");
  }
  return id;
}
