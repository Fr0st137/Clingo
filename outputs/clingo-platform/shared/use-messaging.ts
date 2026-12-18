"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Thread = { id:string; name:string; preview:string|null; preview_mine?:boolean; updated_at:string; unread:boolean };
type Message = { seq:number; body:string; mine:boolean };
class MessagingError extends Error {
  constructor(message:string, readonly status:number){super(message);}
}
async function api<T>(path:string,method="GET",body?:unknown):Promise<T> {
  const response=await fetch("/api/messaging/"+path,{method,cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  const data=await response.json();
  if (!response.ok) throw new MessagingError(data.message || "Nie udało się pobrać wiadomości.",response.status);
  return data;
}

export function useMessaging(panel:"customer"|"provider", contactPath?:string){
  const [threads,setThreads]=useState<Thread[]>([]), [id,select]=useState("");
  const [listLoading,setListLoading]=useState(true);
  const [history,setHistory]=useState<{id:string; rows:Message[]}>({id:"",rows:[]});
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const draft=drafts[id] || "";
  const setDraft=(text:string)=>setDrafts(current=>({...current,[id]:text}));
  const [busy,setBusy]=useState(false), [error,setError]=useState("");
  const [historyError,setHistoryError]=useState(""), [listError,setListError]=useState("");
  const active=useRef(id); active.current=id;
  const refresh=useRef(()=>{}), pending=useRef(new Map<string,{text:string;requestId:string}>());
  const sending=useRef(false);
  const viewport=useRef<HTMLDivElement>(null);
  const loadEarlier=useRef(()=>{});
  const follow=useRef(true);
  const anchor=useRef<{node:Element;top:number}|null>(null);
  useLayoutEffect(()=>{
    const node=viewport.current;
    const saved=anchor.current;
    anchor.current=null;
    if(node && saved && node.contains(saved.node)){
      node.scrollTop+=saved.node.getBoundingClientRect().top-saved.top;
      return;
    }
    if(node && follow.current)node.scrollTop=node.scrollHeight;
  },[history]);
  function scroll(){
    const node=viewport.current;
    if(!node)return;
    const wasFollowing=follow.current;
    follow.current=node.scrollHeight-node.clientHeight-node.scrollTop<60;
    if(follow.current && !wasFollowing)refresh.current();
    if(node.scrollTop===0)loadEarlier.current();
  }
  useEffect(()=>{
    let live=true, running=false;
    const params=new URLSearchParams(location.search);
    const order=params.get("order"), client=params.get("client");
    let entry = contactPath ?? (client ? "clients/"+encodeURIComponent(client) : order ? "orders/"+encodeURIComponent(order)+"/visits/"+encodeURIComponent(params.get("visit") || "1") : "");
    let chosen="", entryError="", syncNeeded=true;
    async function list(){
      if(running) return;
      running=true;
      try{
        if(entry){
          try {
            const thread=await api<Thread>(entry,"POST");
            chosen=thread.id;
            entry="";
            entryError="";
          }catch(e){
            entryError=(e as Error).message;
            if(e instanceof MessagingError && [400,403,404].includes(e.status))entry="";
          }
        }
        if (contactPath) {
          if (live) {
            setListError(entryError);
            if (chosen) select(chosen);
          }
          return;
        }
        let contactError = "";
        if (syncNeeded) {
          try {
            await api("contacts/"+panel, "POST");
            syncNeeded = false;
          } catch (e) {
            contactError = (e as Error).message;
          }
        }
        const all:Thread[]=[];
        for(let offset=0;live;offset+=50){
          const page=await api<Thread[]>("threads?panel="+panel+"&offset="+offset);
          all.push(...page);
          if(page.length<50) break;
        }
        if (live) {
          setListError((active.current ? "" : entryError) || contactError);
          setThreads([...new Map(all.map(thread => [thread.id, thread])).values()]);
          select(current => current || chosen || ((order || client) ? "" : all[0]?.id) || "");
        }
      } catch (e) {
        if (live) setListError((e as Error).message);
      } finally {
        running = false;
        if (live) setListLoading(false);
      }
    }
    void list(); const timer=setInterval(()=>{if(!document.hidden)void list();},12000);
    return ()=>{live=false;clearInterval(timer);};
  },[panel,contactPath]);
  useEffect(()=>{
    anchor.current=null;follow.current=true;setHistoryError("");setError("");
    if(!id)return;
    const path="threads/"+id, rows:Message[]=[];
    let live=true, fetching=false, again=false, cursor=0, read=0, connected=false, retryHistory=false;
    let ws:WebSocket|undefined, retry:ReturnType<typeof setTimeout>;
    async function sync(){
      if(fetching){again=true;return;} fetching=true;
      try{
        do {
          again=false;
          const page=await api<Message[]>(path+"/messages"+(cursor?"?after="+cursor:""));
          if(!live)return;
          rows.push(...page);cursor=rows.at(-1)?.seq??0;
          setHistory({id,rows:[...rows]});
          if(!document.hidden && follow.current && cursor>read){await api(path+"/read","PUT",{seq:cursor});read=cursor;}
          if(!live)return;
          retryHistory=false;setHistoryError("");
          if(page.length===100)again=true;
        }while(live && again);
      }catch(e){if(live){retryHistory=true;setHistoryError((e as Error).message);}}finally{fetching=false;}
    }
    async function connect(){
      try{
        const {ticket}=await api<{ticket:string}>(path+"/ticket","POST");
        if(!live)return;
        const url=new URL(process.env.NEXT_PUBLIC_API_URL || (location.hostname==="localhost"?"http://localhost:4000":location.origin));
        url.protocol=url.protocol==="https:"?"wss:":"ws:";url.pathname="/messaging/live";
        ws=new WebSocket(url);ws.onopen=()=>ws?.send(JSON.stringify({ticket}));
        ws.onmessage=()=>{connected=true;void sync();};
        ws.onclose=()=>{connected=false;if(live)retry=setTimeout(connect,5000);};
      }catch{if(live)retry=setTimeout(connect,5000);}
    }
    let loadingEarlier=false, exhausted=false;
    loadEarlier.current=async ()=>{
      const first=rows[0]?.seq;
      if(!first || first<=1 || exhausted || loadingEarlier)return;
      loadingEarlier=true;
      try{
        const page=await api<Message[]>(path+"/messages?before="+first);
        if(!live)return;
        exhausted=page.length<100;
        if(page.length){
          const firstVisible=viewport.current?.querySelector("[data-message-seq]");
          if(firstVisible)anchor.current={node:firstVisible,top:firstVisible.getBoundingClientRect().top};
          rows.unshift(...page);setHistory({id,rows:[...rows]});}
      }catch(e){if(live)setError((e as Error).message);}finally{loadingEarlier=false;}
    };
    refresh.current=()=>void sync();void sync();void connect();
    const timer=setInterval(()=>{if((!connected || retryHistory)&&!document.hidden)void sync();},5000);
    const visible=()=>{if(!document.hidden)void sync();};
    document.addEventListener("visibilitychange",visible);
    return ()=>{live=false;loadEarlier.current=()=>{};refresh.current=()=>{};clearInterval(timer);clearTimeout(retry);ws?.close();document.removeEventListener("visibilitychange",visible);};
  },[id]);
  async function send(){
    const text=draft.trim();
    if(!id||!text||sending.current)return;
    const previous=pending.current.get(id);
    const requestId=previous?.text===text ? previous.requestId : crypto.randomUUID();
    pending.current.set(id,{text,requestId});sending.current=true;setBusy(true);setError("");
    try{await api("threads/"+id+"/messages","POST",{text,requestId});pending.current.delete(id);setDraft("");if(active.current===id){follow.current=true;refresh.current();}}
    catch(e){if(active.current===id)setError((e as Error).message);}finally{sending.current=false;setBusy(false);}
  }
  return {viewport,scroll,threads,id,select,messages:history.id===id?history.rows:[],draft,setDraft,busy,listLoading,historyLoading:!!id && history.id!==id,error:error || historyError || listError,send};
}
