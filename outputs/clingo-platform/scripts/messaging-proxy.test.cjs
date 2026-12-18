const {test}=require("node:test");
const assert=require("node:assert/strict");
const {NextRequest}=require("next/server");
const ts=require("typescript");
const fs=require("node:fs");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../shared/messaging-proxy.ts"),"utf8");
const out={};
new Function("exports",ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(out);
for(const cookie of ["clingo-session","clingo-provider-session"]){
  test(cookie+" forwards the session and history cursor to messaging",async t=>{
    const route=out.messagingProxy(cookie,"http://api.test");
    const id="12345678-1234-1234-1234-123456789abc";
    const segments=["threads",id,"messages"];
    const url="http://panel.test/api/messaging/"+segments.join("/")+"?after=7";
    t.mock.method(global,"fetch",async (address,init)=>{
      assert.equal(address,"http://api.test/messaging/"+segments.join("/")+"?after=7");
      assert.equal(init.headers.Authorization,"Bearer sample");
      return Response.json([{seq:8}]);
    });
    const ctx={params:Promise.resolve({path:segments})};
    const res=await route(new NextRequest(url,{headers:{cookie:cookie+"=sample"}}),ctx);
    assert.deepEqual(await res.json(),[{seq:8}]);
    assert.equal((await route(new NextRequest(url),ctx)).status,401);
    assert.equal((await route(new NextRequest(url,{method:"POST",headers:{origin:"http://other.test"}}),ctx)).status,403);
  });
}
