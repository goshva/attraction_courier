import { test, expect, afterEach } from "bun:test";
import { createPilot, open, tick, cohort, tasks, update, moscow, addDays } from "./store";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let db: ReturnType<typeof open>;
function setup(){
  db=open(":memory:");
  createPilot(db,"Москва","2026-12-28","Юг");
}
afterEach(()=>db?.close());
test("МСК, новый год и високосная дата",()=>{
  setup();
  expect(moscow(new Date("2026-12-31T21:01:00Z"))).toBe("2027-01-01T00:01");
  expect(addDays("2028-02-28",1)).toBe("2028-02-29");
  expect(()=>addDays("2026-02-29",1)).toThrow();
});
test("первый запуск, пропуски, остановка размещений и независимые пилоты",()=>{
  setup();
  expect(tick(db,"2026-12-28T08:29")).toBe(0);
  expect(tick(db,"2026-12-28T08:30")).toBe(1);
  expect(tick(db,"2026-12-28T08:31")).toBe(0);
  tick(db,"2027-01-10T23:59");
  const count=tasks(db,"all").length;
  expect(count).toBe(5*5+1+3+4*14+1+2+1);
  expect(db.query("SELECT max(day) d FROM tasks WHERE code='publish'").get()).toEqual({d:5});
  createPilot(db,"Запад","2026-12-28","ЗАО");
  expect(tick(db,"2027-01-10T23:59")).toBe(count);
  expect(tick(db,"2027-04-10T18:00")).toBe(2);
});
test("группы по источникам, отсчёт от первой смены, поздний ввод",()=>{
  setup();
  const now="2027-04-10T21:00";
  tick(db,now);
  for(const name of ["vk","max"])cohort(db,1,"2027-01-10","ДС",name,3,now);
  expect(()=>cohort(db,1,"2027-01-10","ДС","vk",3,now)).toThrow();
  expect(()=>cohort(db,1,"2027-01-11","ДС","hh",1,now)).toThrow();
  expect(tick(db,now)).toBe(6);
  expect(tick(db,now)).toBe(0);
  expect(db.query("SELECT planned FROM tasks WHERE cohort=1 ORDER BY day").all()).toEqual(
    ["2027-02-09","2027-03-11","2027-04-10"].map(d=>({planned:d+"T09:00"})));
});
test("блокировка, история и закрытие",()=>{
  setup();tick(db,"2026-12-28T08:30");
  expect(tasks(db,"overdue","2026-12-28T09:01")).toHaveLength(1);
  expect(()=>update(db,1,"done")).toThrow();
  update(db,1,"blocked","Нет подтверждения");update(db,1,"doing");update(db,1,"done","Нужно 4 смены");
  expect(()=>update(db,1,"doing")).toThrow();
  expect(db.query("SELECT count(*) n FROM history").get()).toEqual({n:3});
  expect(tasks(db,"open")).toHaveLength(0);
});
test("повторный запуск с той же базой",()=>{
  const dir=mkdtempSync(join(tmpdir(),"attraction-"));
  const file=join(dir,"test.sqlite");
  db=open(file);
  try {
    createPilot(db,"Тест","2026-12-28","ДС");
    tick(db,"2026-12-28T08:30");update(db,1,"done","Проверено");db.close();
    db=open(file);expect(tick(db,"2026-12-28T08:30")).toBe(0);
    expect(tasks(db,"done")).toHaveLength(1);
  }finally{db.close();rmSync(dir,{recursive:true,force:true})}
});
