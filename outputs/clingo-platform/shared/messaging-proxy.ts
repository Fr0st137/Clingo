import { NextRequest } from "next/server";

export function messagingProxy(cookie: string, api: string) {
  return async (request: NextRequest, context: {params: Promise<{path: string[]}>}) => {
    const path = (await context.params).path.join("/");
    const allowed = request.method === "GET" ? /^(threads|threads\/[\da-f-]{36}\/messages)$/ :
      request.method === "PUT" ? /^threads\/[\da-f-]{36}\/read$/ :
      /^(contacts\/(customer|provider)|clients\/[\da-f-]{36}|orders\/[\da-f-]{36}\/visits\/[\w-]+|threads\/[\da-f-]{36}\/(messages|ticket))$/;
    if (!allowed.test(path)) return new Response(null,{status:404});
    const origin=request.headers.get("origin");
    if (origin && origin !== request.nextUrl.origin) return new Response(null,{status:403});
    const token=request.cookies.get(cookie)?.value;
    if (!token) return Response.json({message:"Zaloguj się, aby otworzyć czat."},{status:401});
    try {
      const response=await fetch(api+"/messaging/"+path+request.nextUrl.search,{
        method:request.method,cache:"no-store",signal:AbortSignal.timeout(10000),
        headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        body:request.method==="GET"?undefined:await request.text()
      });
      return new Response(response.body,{status:response.status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
    } catch { return Response.json({message:"Brak połączenia z czatem."},{status:503}); }
  };
}
