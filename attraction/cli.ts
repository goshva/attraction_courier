import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { rules } from "./processes";
import { cohort, createPilot, moscow, open, tasks, tick, update } from "./store";

const [cmd="help",...a]=Bun.argv.slice(2);
const help=`Притяжение. Команды bun cli.ts
  rules                                      расписание по Москве
  demo                                       показать пример без записи на диск
  new "Название" ГГГГ-ММ-ДД "Точки"          создать пилот
  pilots                                     список пилотов
  tick                                       создать наступившие задачи
  watch                                      проверять каждую минуту
  list [open|all|overdue|todo|doing|blocked|done]
  show ID                                    задание и история
  set ID doing|blocked|done "Комментарий"
  cohort ID_пилота ГГГГ-ММ-ДД "ДС" источник число_первых_выходов
  cohorts                                    группы курьеров`;
function id(i=0) {
  const value=Number(a[i]);
  if (!Number.isSafeInteger(value)||value<=0) throw Error("Ожидался положительный целый ID");
  return value;
}

function main() {
  if (cmd==="help") return console.log(help);
  if (cmd==="demo") {
    const db=open(":memory:");
    try {
      const now="2027-01-11T20:00";
      createPilot(db,"Демо","2027-01-11","Учебный ДС");
      console.log("Первый день, 20:00 МСК. Задач:",tick(db,now));
      console.table(tasks(db,"open",now).map(({id,owner,title,due})=>({id,owner,title,due})));
      console.log("Повторная проверка. Новых задач:",tick(db,now));
    } finally { db.close(); }
    return;
  }
  if (cmd==="rules") return console.table(rules.map(r=>({
    код:r.code, задача:r.title, роль:r.owner, дни:(r.scope==="pilot"?"День ":"После выхода +")+r.days.join(","),
    время:r.at+"–"+r.due
  })));
  const path=process.env.ATTRACTION_DB || fileURLToPath(new URL("attraction.sqlite",import.meta.url));
  const db=open(resolve(path));
  const run=()=>console.log(moscow(),"МСК. Создано задач:",tick(db));
  try {
    switch(cmd) {
      case "new":
        console.log("ID пилота:",createPilot(db,a[0],a[1],a[2])); run(); break;
      case "pilots": console.table(db.query("SELECT * FROM pilots").all()); break;
      case "tick": run(); break;
      case "watch":
        console.log("База:",resolve(path));
        run();
        const timer=setInterval(()=>{try { run(); } catch(e){console.error(e);}},60000);
        const stop=()=>{clearInterval(timer);db.close()};
        process.once("SIGINT",stop);process.once("SIGTERM",stop);return;
      case "list": tick(db);console.table(tasks(db,a[0])); break;
      case "show": {
        const task=db.query(`SELECT t.*,p.name,p.area,c.first_shift,c.store,c.source,c.headcount
          FROM tasks t JOIN pilots p ON p.id=t.pilot LEFT JOIN cohorts c ON c.id=t.cohort WHERE t.id=?`).get(id());
        if(!task) throw Error("Задача не найдена");
        console.log(task);console.table(db.query("SELECT changed,status,note FROM history WHERE task=? ORDER BY id").all(id()));break;
      }
      case "set": update(db,id(),a[1],a.slice(2).join(" "));console.log("Статус сохранён");break;
      case "cohort":
        console.log("ID группы:",cohort(db,id(),a[1],a[2],a[3],Number(a[4])));run();break;
      case "cohorts": console.table(db.query("SELECT * FROM cohorts").all());break;
      default: throw Error(help);
    }
  } finally { if(cmd!=="watch") db.close(); }
}
try { main(); } catch(e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode=1;
}
