import {resolve} from "node:path";
import {connect,state,change} from "./web";
import {tick} from "./store";

const path=resolve(process.env.ATTRACTION_DB||import.meta.dir+"/attraction.sqlite");
const live=connect(path);
const demo=connect(path+".demo.sqlite",true);
const port=Number(process.env.PORT || (Bun.argv.includes("--dev") ? 3142 : 3141));
const base="http://127.0.0.1:"+port;
const files:Record<string,string>={"/":"index.html","/app.js":"app.js","/style.css":"style.css","/icons.js":"icons.js"};
const server=Bun.serve({
  hostname:"127.0.0.1",port,maxRequestBodySize:32768,
  async fetch(req){
    const u=new URL(req.url), q=u.searchParams;
    if(!["127.0.0.1:"+port,"localhost:"+port].includes(u.host)||
       req.headers.get("origin")&&req.headers.get("origin")!==u.origin)return new Response("Forbidden",{status:403});
    if(Object.hasOwn(files,u.pathname))return new Response(Bun.file(import.meta.dir+"/public/"+files[u.pathname]),{headers:{
      "Cache-Control":"no-store","Content-Security-Policy":"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    }});
    if(u.pathname!=="/api")return new Response("Not found",{status:404});
    try{
      const pilots=live.query<{id:number},[]>("SELECT * FROM pilots ORDER BY id DESC").all();
      const key=q.get("pilot")||String(pilots[0]?.id||"demo");
      const db=key==="demo"?demo:live,id=key==="demo"?1:Number(key);
      if(req.method==="GET"){
        if(q.has("task"))return Response.json(db.query(`SELECT h.* FROM history h JOIN tasks t ON t.id=h.task
          WHERE h.task=? AND t.pilot=? ORDER BY h.id DESC`).all(Number(q.get("task")),id));
        return Response.json({pilots,key,...state(db,id)},{headers:{"Cache-Control":"no-store"}});
      }
      if(req.method!=="POST"||!req.headers.get("content-type")?.startsWith("application/json"))return new Response("JSON required",{status:400});
      const action=q.get("action")||"";
      const body=await req.json();
      const target=action==="new"?live:db;
      const result=target.transaction(()=>change(target,id,action,body)).immediate();
      return Response.json({key:action==="new"?String(result):key});
    }catch(e){
      let error=e instanceof Error?e.message:"Ошибка запроса";
      if(error.includes("UNIQUE"))error="Такая запись уже существует";
      return Response.json({error},{status:400});
    }
  }
});
setInterval(()=>{for(const db of [live,demo])try{tick(db)}catch(err){console.error(err)}},60000);
console.log("Притяжение:",base,server.port,"База:",path);
