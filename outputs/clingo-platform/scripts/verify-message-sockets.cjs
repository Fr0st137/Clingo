const assert = require("node:assert/strict");
const { EventEmitter, once } = require("node:events");
const { randomUUID } = require("node:crypto");
const { createServer } = require("node:http");
const { WebSocket } = require("ws");
const pg = require("pg");
const { MessageSockets } = require("../apps/api/dist/messaging/message-sockets");
const { messageInput, sequence } = require("../apps/api/dist/messaging/messaging.service");

async function main() {
  assert.throws(() => sequence("-1"));
  assert.throws(() => sequence("2147483648"));
  assert.throws(() => messageInput({ requestId: randomUUID(), text: " " }));
  assert.throws(() => messageInput({ requestId: "123", text: "test" }));
  const count = Number(process.env.CHAT_PEERS || 1000);
  const eventCount = 100;
  const rooms = Array.from({ length: 10 }, () => randomUUID());
  const tickets = new Map();
  let listener;
  const OriginalClient = pg.Client;
  pg.Client = class extends EventEmitter {
    constructor() { super(); listener = this; }
    async connect() {}
    async query(q) { assert.equal(q, "LISTEN clingo_thread_changed"); }
    async end() {}
  };
  const chat = { redeem: async ticket => {
    const id = tickets.get(ticket);
    assert.ok(id);
    tickets.delete(ticket);
    return id;
  }};
  const gateway = new MessageSockets(chat, { get: (_, value) => value });
  const server = createServer();
  const clients = [];
  const timings = [];
  const sent = rooms.map(() => []);
  const received = Array(count).fill(0);
  const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
  let url;
  function socket() {
    const options = { handshakeTimeout: 5000 };
    if (process.env.CHAT_MEMORY_STREAM === "1") {
      options.createConnection = () => {
        const [client, inbound] = require("node:stream").duplexPair();
        inbound.once("close", () => client.destroy());
        client.once("close", () => inbound.destroy());
        server.emit("connection",inbound);
        return client;
      };
    }
    return new WebSocket(url, options);
  }
  async function connect(index) {
    const client = socket();
    clients.push(client);
    await once(client, "open");
    const ready = once(client, "message");
    const room = index % rooms.length;
    const ticket = require("node:crypto").randomBytes(32).toString("hex");
    tickets.set(ticket,rooms[room]);
    client.send(JSON.stringify({ ticket }));
    assert.equal(JSON.parse((await ready)[0]).type, "ready");
    client.on("message", data => {
      assert.equal(JSON.parse(data).type, "changed");
      const time = sent[room][received[index]++];
      assert.ok(time !== undefined, "wrong room or duplicate signal");
      timings.push(performance.now()-time);
    });
  }
  try {
    gateway.attach(server, []);
    server.listen(0,"127.0.0.1");
    await once(server,"listening");
    url = "ws://127.0.0.1:" + server.address().port + "/messaging/live";
    for (let i=0; i<count; i+=25)
      await Promise.all(Array.from({ length: Math.min(25,count-i) }, (_,n) => connect(i+n)));
    const denied = socket();
    await once(denied, "open");
    const closed = once(denied, "close");
    denied.send(JSON.stringify({ ticket: "0".repeat(64) }));
    await closed;
    for (let i=0; i<eventCount; i++) {
      const room = i % rooms.length;
      sent[room].push(performance.now());
      listener.emit("notification",{ payload: rooms[room] });
      await sleep(20);
    }
    const until = Date.now()+5000;
    while (received.some((n,i) => n !== sent[i % rooms.length].length) && Date.now()<until) await sleep(10);
    received.forEach((n,i) => assert.equal(n,sent[i % rooms.length].length));
    timings.sort((a,b) => a-b);
    console.log(JSON.stringify({ connections: count, notifications: timings.length, p95TransportMs: timings[Math.floor(timings.length*0.95)] }));
  } finally {
    for (const client of clients) client.terminate();
    await gateway.onModuleDestroy();
    await new Promise(resolve => server.close(resolve));
    pg.Client = OriginalClient;
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
