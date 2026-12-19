import {test,expect} from "bun:test";
import {change,connect,state} from "./web";
import {addDays,moscow,tasks} from "./store";

const today=moscow().slice(0,10);
function testDb(){
 const db=connect(":memory:");
 change(db,0,"new",{name:"Юг",start:today,area:"Москва"});
 change(db,0,"new",{name:"Север",start:today,area:"Москва"});
 return db;
}
test("план из Excel и независимость пилотов",()=>{
 const db=testDb();
 try{
  const m=state(db,1).media;
  expect(m.length).toBe(85);
  expect(m.reduce((s,i)=>s+i.price*i.qty,0)).toBe(13758);
  expect(m.reduce((s,i)=>s+i.leads*i.qty,0)).toBeCloseTo(58.674);
  change(db,1,"media",{...m[0],qty:3,replies:4,duplicates:1,spent:500});
  expect(state(db,1).media[0].qty).toBe(3);
  expect(state(db,2).media[0].qty).toBe(1);
  expect(()=>change(db,1,"media",{...m[0],duplicates:5,replies:4})).toThrow();
  expect(()=>change(db,1,"media",{...m.find(m=>m.tag==="job_6"),qty:1})).toThrow();
 }finally{db.close()}
});
test("повторение, перенос статуса, защита будущих задач",()=>{
 const db=testDb();
 try{
  change(db,1,"task",{title:"Аудит",due:addDays(today,1)+"T10:00",owner:"Контроль",criteria:"Отчёт",interval:"7",repeat:3});
  const first=db.query<{id:number},[]>("SELECT id FROM tasks WHERE title='Аудит' ORDER BY day").all();
  expect(first).toHaveLength(3);
  expect(state(db,1).future.filter((t:any)=>t.title==="Аудит")).toHaveLength(2);
  expect(tasks(db).filter(t=>t.title==="Аудит")).toHaveLength(1);
  expect(()=>change(db,2,"status",{id:first[0].id,status:"doing"})).toThrow();
  expect(()=>change(db,1,"status",{id:first[1].id,status:"doing"})).toThrow();
  change(db,1,"status",{id:first[0].id,status:"done",note:"Проверено"});
  expect(tasks(db,"done")).toHaveLength(1);
  expect(tasks(db,"open",addDays(today,7)+"T10:00").filter(t=>t.title==="Аудит")).toHaveLength(1);
 }finally{db.close()}
});
test("все сроки календаря и проверки по группе",()=>{
 const db=testDb();
 try{
  change(db,1,"cohort",{date:today,source:"vv_vk_01",store:"ДС1",count:3});
  const s=state(db,1);
  expect(s.tasks.length+s.future.length).toBe(93);
  expect(s.future.filter((t:any)=>t.code==="retention")).toHaveLength(3);
 }finally{db.close()}
});
