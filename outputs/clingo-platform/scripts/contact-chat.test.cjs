const {test}=require("node:test");
const assert=require("node:assert/strict");
const {MessagingService}=require("../apps/api/dist/messaging/messaging.service");

test("two visits and the linked customer card resolve to one customer-company thread", async ()=>{
  const threads=new Map();
  const manager={query:async(sql,args)=>{
    if(sql.includes("FROM provider_clients"))return [{id:"customer",account_id:"company"}];
    assert.deepEqual(args,["customer","company"]);
    const key=args.join("/");
    if(sql.startsWith("INSERT")){if(!threads.has(key))threads.set(key,{id:"contact"});return [];}
    return [threads.get(key)];
  }};
  const chat=new MessagingService({transaction:fn=>fn(manager)},{sessionUser:async token=>({id:token})},{});
  chat.assignment=async()=>({customer:{id:"customer"},accountId:"company"});
  for(const entry of [chat.open("customer","order-one","1"),chat.open("customer","order-two","2"),chat.openClient("owner","card")])
    assert.deepEqual(await entry,{id:"contact"});
  assert.equal(threads.size,1);
});
