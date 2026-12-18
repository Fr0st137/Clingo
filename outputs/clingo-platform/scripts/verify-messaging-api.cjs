const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");

async function main() {
  const [first,other] = JSON.parse(readFileSync(process.env.CHAT_FIXTURES,"utf8"));
  assert.ok(first && other && first.customerToken !== other.customerToken);
  const api = process.env.CHAT_API || "http://127.0.0.1:4000";
  async function call(path, token, body, method) {
    const result = await fetch(new URL("/messaging/"+path,api),{
      method:method || (body===undefined ? "GET" : "POST"),
      headers:{"content-type":"application/json",...(token ? {authorization:"Bearer "+token} : {})},
      body:JSON.stringify(body),signal:AbortSignal.timeout(10000)
    });
    return { status:result.status,data:await result.json() };
  }
  const route="orders/"+first.orderId+"/visits/"+encodeURIComponent(first.visitId);
  const opened=await Promise.all([first.customerToken,first.providerToken].map(token=>call(route,token,{})));
  assert.ok(opened.every(result=>result.status===201));
  assert.equal(opened[0].data.id,opened[1].data.id);
  const thread="threads/"+opened[0].data.id, messages=thread+"/messages";
  assert.equal((await call(messages)).status,401);
  assert.equal((await call(messages,other.customerToken)).status,404);
  assert.equal((await call(thread+"/ticket",other.customerToken,{})).status,404);
  const msg={ requestId:randomUUID(),text:"Test integracyjny wiadomości" };
  assert.equal((await call(messages,other.customerToken,msg)).status,404);
  const duplicates=await Promise.all(Array.from({length:5},()=>call(messages,first.customerToken,msg)));
  assert.ok(duplicates.every(result=>result.status===201 && result.data.seq===duplicates[0].data.seq));
  const seq=duplicates[0].data.seq;
  assert.equal((await call(messages,first.customerToken,{...msg,text:"Inna treść"})).status,409);
  const after=await call(messages+"?after="+(seq-1),first.providerToken);
  assert.equal(after.status,200);
  assert.equal(after.data.filter(row=>row.request_id===msg.requestId).length,1);
  assert.equal(after.data[0].body,msg.text);
  assert.equal((await call(thread+"/read",first.providerToken,{seq},"PUT")).status,200);
  assert.equal((await call(thread+"/read",first.providerToken,{seq:0},"PUT")).status,200);
  const inbox=await call("threads",first.providerToken);
  assert.ok(inbox.data.find(row=>row.id===opened[0].data.id).read_seq>=seq);
  console.log("OK: shared thread, access, concurrent retries, cursor and read position.");
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});
