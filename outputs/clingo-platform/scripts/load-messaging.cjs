const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const { setTimeout: sleep } = require("node:timers/promises");
const WebSocket = require("ws");

// Fixtures must reference independent, writable visits in the test deployment.
async function main() {
  const fixtures = JSON.parse(readFileSync(process.env.CHAT_FIXTURES, "utf8"));
  assert.ok(Array.isArray(fixtures) && fixtures.length);
  const api = new URL(process.env.CHAT_API || "http://127.0.0.1:4000");
  const live = new URL("/messaging/live",api);
  live.protocol = api.protocol === "https:" ? "wss:" : "ws:";
  const clients = [], rooms = [], pending = new Map(), elapsed = [], tasks = [];
  let failure;
  const rate = Number(process.env.CHAT_RATE || 50);
  const seconds = Number(process.env.CHAT_SECONDS || 30);
  assert.ok(Number.isInteger(rate) && rate>0 && Number.isInteger(seconds) && seconds>0);
  async function request(path,token,body,method) {
    const res = await fetch(new URL("/messaging/"+path,api),{
      method: method || (body === undefined ? "GET" : "POST"),
      headers: { authorization: "Bearer "+token, "content-type":"application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) throw Error(path+" HTTP "+res.status);
    return res.json();
  }
  async function prepare({ customerToken, providerToken, orderId, visitId }) {
    const { id } = await request("orders/"+orderId+"/visits/"+encodeURIComponent(visitId),customerToken,{});
    const path = "threads/"+id+"/messages";
    const baseline = await request(path,providerToken);
    let cursor = baseline.at(-1)?.seq || 0;
    const { ticket } = await request("threads/"+id+"/ticket",providerToken,{});
    const ws = new WebSocket(live, { handshakeTimeout: 10000 });
    clients.push(ws);
    await once(ws,"open");
    const ready = once(ws,"message",{ signal: AbortSignal.timeout(10000) });
    ws.send(JSON.stringify({ticket}));
    assert.equal(JSON.parse((await ready)[0]).type,"ready");
    let fetching=false, changed=false;
    ws.on("error", err => { failure = err; });
    ws.on("message",async () => {
      changed=true;
      if (fetching) return;
      fetching=true;
      try {
        while (changed) {
          changed=false;
          const rows=await request(path+"?after="+cursor,providerToken);
          for (const row of rows) {
            cursor=row.seq;
            if (pending.has(row.request_id)) {
              elapsed.push(performance.now()-pending.get(row.request_id));
              pending.delete(row.request_id);
            }
          }
          if (rows.length===100) changed=true;
        }
      } catch(err) { failure=err; }
      finally { fetching=false; }
    });
    return { path, customerToken };
  }
  try {
    for (let i=0;i<fixtures.length;i+=20)
      rooms.push(...await Promise.all(fixtures.slice(i,i+20).map(prepare)));
    assert.equal(new Set(rooms.map(room=>room.path)).size,rooms.length,"use distinct test visits");
    const start=performance.now();
    for (let i=0;i<rate*seconds;i++) {
      if (failure) throw failure;
      const room=rooms[i%rooms.length], requestId=randomUUID();
      pending.set(requestId,performance.now());
      tasks.push(request(room.path,room.customerToken,{ requestId,text:"Clingo load test" }).catch(err=>{ failure=err; }));
      await sleep(Math.max(0,start+(i+1)*1000/rate-performance.now()));
    }
    await Promise.all(tasks);
    const deadline=Date.now()+10000;
    while (!failure && pending.size && Date.now()<deadline) await sleep(20);
    if (failure) throw failure;
    assert.equal(pending.size,0,"undelivered messages");
    elapsed.sort((a,b)=>a-b);
    const p95=elapsed[Math.ceil(elapsed.length*0.95)-1];
    console.log(JSON.stringify({ connections:rooms.length,messages:elapsed.length,targetPerSecond:rate,p95EndToEndMs:p95 }));
    assert.ok(p95<1000,"p95 exceeded one second");
  } finally { for (const ws of clients) ws.terminate(); }
}
main().catch(err=>{ console.error(err.message); process.exitCode=1; });
