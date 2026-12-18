const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const root = path.resolve(__dirname,"..");
const playwright = (() => {
  try { return require("playwright"); } catch {
    return require(path.join(process.env.USERPROFILE,".cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright"));
  }
})();

// Render the actual chat components in Chromium, with the surrounding navigation omitted.
function bundle(provider) {
  const sources = {};
  const add = (name,src) => { sources[name] = "function(require,module,exports){"+src+"\n}"; };
  for (const [name,pkg,file] of [
    ["react","react","react.production.js"],["react/jsx-runtime","react","react-jsx-runtime.production.js"],
    ["react-dom","react-dom","react-dom.production.js"],["react-dom/client","react-dom","react-dom-client.production.js"],
    ["scheduler","scheduler","scheduler.production.js"]
  ]) add(name,fs.readFileSync(path.join(path.dirname(require.resolve(pkg+"/package.json")),"cjs",file),"utf8"));
  for (const [name,file] of [
    ["../../../shared/use-messaging","shared/use-messaging.ts"],
    ["screen",provider?"apps/provider/components/provider-chat-page.tsx":"apps/web/components/chat-view.tsx"]
  ]) add(name,ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}
  }).outputText);
  add("./provider-shell","exports.ProviderShell=({children,live})=>require('react').createElement('div',{className:live?'provider-live-screen':undefined},children);");
  add("lucide-react","exports.Search=()=>null;");
  return `const process={env:{}};const modules={${Object.entries(sources).map(([k,v])=>JSON.stringify(k)+":"+v).join(",")}};
    const cache={}; function require(name){if(!cache[name]){const m=cache[name]={exports:{}};modules[name](require,m,m.exports);}return cache[name].exports;}
    const root=require("react-dom/client").createRoot(document.querySelector("main"));
    const popup=${provider} && location.search==="?popup";
    root.render(require("react").createElement(popup ? require("screen").ClientChatPopup : require("screen").${provider?"ProviderChatPage":"ChatView"},
      popup ? {contactPath:"clients/example",name:"Klient 2",onClose:()=>root.unmount()} : {}));`;
}
async function main(){
  const browser=await playwright.chromium.launch({channel:"chrome",headless:true});
  const rows=[],sockets=new Set(), errors=[];
  let loseReply=false, failCustomerHistory=false, failEntry=false, failProviderContacts=false, emptyProviderThreads=false;
  const receipts=[], customerSockets=new Set();
  let offline=false;
  const webCss=await require("postcss")([require("tailwindcss")({content:[path.join(root,"apps/web/components/chat-view.tsx")]})])
    .process(fs.readFileSync(path.join(root,"apps/web/app/globals.css"),"utf8"),{from:undefined});
  async function panel(role){
    const provider=role==="provider", context=await browser.newContext(), page=await context.newPage();
    page.on("pageerror",err=>errors.push(err.message));
    await context.routeWebSocket("**/messaging/live",socket=>{
      socket.onMessage(()=>{sockets.add(socket);if(!provider)customerSockets.add(socket);socket.send('{"type":"ready"}');});
      socket.onClose(()=>{sockets.delete(socket);customerSockets.delete(socket);});
    });
    const script=bundle(provider);
    const css=provider?fs.readFileSync(path.join(root,"apps/provider/app/globals.css"),"utf8"):webCss.css;
    await context.route("**/*",async route=>{
      const req=route.request(), url=new URL(req.url()), p=url.pathname, json=data=>route.fulfill({json:data});
      if(p==="/chat")return route.fulfill({contentType:"text/html; charset=utf-8",body:'<link rel="stylesheet" href="/chat.css"><main></main><script src="/app.js"></script>'});
      if(p==="/chat.css")return route.fulfill({contentType:"text/css",body:css});
      if(p==="/app.js")return route.fulfill({contentType:"text/javascript; charset=utf-8",body:script});
      if(provider && /^\/figma-assets\/chat\/[a-z-]+\.(svg|png)$/.test(p))
        return route.fulfill({path:path.join(root,"apps/provider/public",p)});
      if(!p.startsWith("/api/messaging/"))return route.fulfill({status:204});
      if(p.endsWith("/clients/example")){
        if(failEntry){failEntry=false;return route.fulfill({status:503,json:{message:"Kontakt chwilowo niedostępny"}});}
        return json({id:"two"});
      }
      if(p.endsWith("/contacts/"+role)){
        if(provider && failProviderContacts)return route.fulfill({status:503,json:{message:"Synchronizacja kontaktów niedostępna"}});
        return json({ok:true});
      }
      if(p.endsWith("/threads")){
        assert.equal(url.searchParams.get("panel"),role);
        if(provider && emptyProviderThreads)return json([]);
        return json(["one","two"].map((id,i)=>({id,name:(provider?"Klient ":"Firma ")+(i+1),preview:provider && i===1 ? "Ostatnia odpowiedź" : null,preview_mine:provider && i===1,updated_at:new Date().toISOString(),unread:false})));
      }
      const [,id,action]=p.match(/threads\/(one|two)\/(messages|read|ticket)$/)||[];
      assert.ok(id,p);
      if(action==="ticket" && !provider && offline)return route.fulfill({status:503,json:{message:"Offline"}});
      if(action==="ticket")return json({ticket:"x"});
      if(action==="read"){receipts.push({role,id,seq:req.postDataJSON().seq});return json({ok:true});}
      if(req.method()==="POST"){
        const {text,requestId}=req.postDataJSON();
        if(!rows.some(r=>r.id===id && r.role===role && r.requestId===requestId))
          rows.push({id,seq:rows.length+1,body:text,role,requestId});
        if(loseReply){loseReply=false;return route.fulfill({status:503,json:{message:"Przerwane połączenie"}});}
        for(const socket of sockets)socket.send('{"type":"changed"}');
        return json({ok:true});
      }
      if(!provider && failCustomerHistory){
        failCustomerHistory=false;return route.fulfill({status:503,json:{message:"Błąd historii"}});
      }
      let history=rows.filter(r=>r.id===id);
      if(url.searchParams.has("after"))history=history.filter(r=>r.seq>Number(url.searchParams.get("after"))).slice(0,100);
      else {
        if(url.searchParams.has("before"))history=history.filter(r=>r.seq<Number(url.searchParams.get("before")));
        history=history.slice(-100);
      }
      return json(history.map(r=>({...r,mine:r.role===role})));
    });
    await page.goto("https://chat.test/chat");
    await page.getByRole("button",{name:provider?/Klient 1/:/Firma 1/}).waitFor();
    return page;
  }
  try{
    failProviderContacts=true;
    const customer=await panel("customer"), provider=await panel("provider");
    const input=page=>page.getByRole("textbox",{name:"Wiadomość",exact:true});
    const visible=(page,text)=>page.getByText(text,{exact:true}).first().waitFor({state:"visible",timeout:10000});
    await visible(provider,"Synchronizacja kontaktów niedostępna");
    failProviderContacts=false;
    await visible(provider,"Ty: Ostatnia odpowiedź");
    const search=provider.getByRole("searchbox",{name:"Szukaj klientów"});
    await search.fill(" KLIENT 2 ");
    assert.equal(await provider.getByRole("button",{name:/Klient 1/}).count(),0);
    await search.fill("Jan");
    await visible(provider,"Brak wyników wyszukiwania.");
    await search.clear();
    const bounds=await provider.locator(".message-composer").boundingBox();
    assert.ok(bounds.y+bounds.height <= provider.viewportSize().height);
    assert.ok(await provider.locator(".provider-live-screen .conversation-header img").evaluate(image=>image.decode().then(()=>image.naturalWidth>0)));
    await provider.setViewportSize({width:390,height:844});
    assert.ok(await provider.locator(".chat-content").evaluate(node=>node.scrollWidth<=node.clientWidth));
    await provider.setViewportSize({width:1280,height:720});
    const first="Czy mogę zostawić klucze w recepcji?", reply="Tak, odbierzemy je przed wizytą.";
    await input(customer).fill(first); await input(customer).press("Enter");
    await visible(provider,first); await visible(customer,first);
    await input(provider).fill(reply); await provider.getByRole("button",{name:"Wyślij",exact:true}).click();
    await visible(customer,reply); await visible(provider,reply);
    await input(customer).fill("szkic");
    await customer.getByRole("button",{name:/Firma 2/}).click();
    await customer.waitForFunction(()=>!document.body.innerText.includes("odbierzemy"));
    assert.equal(await input(customer).inputValue(),"");
    await customer.getByRole("button",{name:/Firma 1/}).click();
    await visible(customer,reply);assert.equal(await input(customer).inputValue(),"szkic");
    await customer.reload();await visible(customer,first);await visible(customer,reply);
    loseReply=true;
    const retry="Wiadomość po ponowieniu";
    await input(customer).fill(retry);await input(customer).press("Enter");
    await customer.getByRole("alert").waitFor();
    assert.equal(await input(customer).inputValue(),retry);
    await input(customer).press("Enter");await visible(provider,retry);
    assert.equal(rows.filter(row=>row.body===retry).length,1);
    assert.equal(rows.length,3);assert.deepEqual(errors,[]);
    offline=true;
    for(const socket of customerSockets){sockets.delete(socket);socket.close({code:1001});}
    const fallback="Odpowiedź przy rozłączonym WebSockecie";
    await input(provider).fill(fallback);await input(provider).press("Enter");
    await visible(customer,fallback);
    offline=false;
    await customer.reload();await visible(customer,fallback);
    failCustomerHistory=true;
    await input(provider).fill("Odzyskana wiadomość");await input(provider).press("Enter");
    await customer.getByRole("alert").filter({hasText:"Błąd historii"}).waitFor();
    await visible(customer,"Odzyskana wiadomość");
    await customer.getByRole("alert").waitFor({state:"hidden"});

    for(let i=0;i<150;i++)rows.push({id:"one",seq:rows.length+1,body:"Historia "+i,role:"provider"});
    await customer.reload();
    await visible(customer,"Historia 149");
    const bubble=customer.locator("[data-message-seq]").first();
    await bubble.waitFor();
    const before=await bubble.getAttribute("data-message-seq");
    const viewport=customer.locator("[data-message-seq]").first().locator("..");
    await viewport.evaluate(el=>{el.scrollTop=0;});
    await visible(customer,first);
    await customer.waitForFunction(seq=>{
      const row=document.querySelector('[data-message-seq="'+seq+'"]');
      return row && Math.abs(row.getBoundingClientRect().top-row.parentElement.getBoundingClientRect().top)<5;
    },before,{timeout:5000});
    await input(provider).fill("Podczas czytania historii");await input(provider).press("Enter");
    await visible(customer,"Podczas czytania historii");
    const last=rows.at(-1).seq;
    assert.ok(!receipts.some(r=>r.role==="customer" && r.seq===last));
    const readAtBottom=customer.waitForResponse(r=>r.url().endsWith("/read") && r.request().postDataJSON().seq===last);
    await viewport.evaluate(el=>{el.scrollTop=el.scrollHeight;});await readAtBottom;
    failEntry=true;await customer.goto("https://chat.test/chat?client=example");
    await customer.getByRole("alert").filter({hasText:"Kontakt chwilowo niedostępny"}).waitFor();
    await customer.getByRole("button",{name:/Firma 2/}).locator('xpath=self::*[@aria-pressed="true"]').waitFor({timeout:18000});
    emptyProviderThreads=true;
    await provider.reload();
    await visible(provider,"Brak rozmów z klientami.");
    await input(provider).fill("Szkic wiadomości");
    assert.equal(await input(provider).inputValue(),"Szkic wiadomości");
    assert.ok(await provider.getByRole("button",{name:"Wyślij",exact:true}).isDisabled());
    assert.equal(await provider.getByRole("link",{name:"Otwórz kartotekę klientów"}).getAttribute("href"),"/clients");
    await provider.goto("https://chat.test/chat?popup");
    await input(provider).fill("Odpowiedź z kartoteki");
    await provider.getByRole("button",{name:"Powiększ rozmowę"}).click();
    assert.equal(await input(provider).inputValue(),"Odpowiedź z kartoteki");
    await input(provider).press("Enter");
    await visible(provider,"Odpowiedź z kartoteki");
    assert.equal(rows.at(-1).id,"two");
    await provider.getByRole("button",{name:"Zamknij rozmowę"}).click();
    await provider.getByRole("dialog").waitFor({state:"detached"});
    assert.deepEqual(errors,[]);
    console.log("OK: both panels, delivery, retries, contact isolation, drafts, pagination, scroll position, read receipts and transient failures.");
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
