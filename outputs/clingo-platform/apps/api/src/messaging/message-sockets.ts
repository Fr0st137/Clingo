import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Server } from "node:http";
import type { Duplex } from "node:stream";
import { MessagingService } from "./messaging.service";

interface Peer {
  once(event: string, handler: (...args: any[]) => void): void;
  on(event: string, handler: (...args: any[]) => void): void;
  send(value: string): void;
  ping(): void;
  terminate(): void;
  readyState: number;
  bufferedAmount: number;
}

@Injectable()
export class MessageSockets implements OnModuleDestroy {
  private rooms = new Map<string, Set<Peer>>();
  private peers = new Map<Peer, boolean>();
  private listener?: { end(): Promise<void> };
  private heartbeat?: NodeJS.Timeout;
  private retry?: NodeJS.Timeout;
  private stopped = false;
  private ready = false;
  private readonly log = new Logger(MessageSockets.name);

  constructor(private chat: MessagingService, private config: ConfigService) {}

  attach(server: Server, origins: string[]) {
    const { WebSocketServer } = require("ws");
    const sockets = new WebSocketServer({ noServer: true, clientTracking: false, maxPayload: 1024, perMessageDeflate: false });
    server.on("upgrade", (req, stream: Duplex, head) => {
      if (req.url !== "/messaging/live" || !this.ready ||
          (req.headers.origin && !origins.includes(req.headers.origin))) return stream.destroy();
      sockets.handleUpgrade(req, stream, head, (peer: Peer) => this.accept(peer));
    });
    this.heartbeat = setInterval(() => {
      for (const [peer, alive] of this.peers) {
        if (!alive) peer.terminate();
        else if (peer.readyState === 1) { this.peers.set(peer,false); peer.ping(); }
      }
    }, 30000);
    this.listen();
  }

  private accept(peer: Peer) {
    this.peers.set(peer,true);
    let room: Set<Peer> | undefined;
    let thread = "";
    let started = false;
    const timeout = setTimeout(() => peer.terminate(), 5000);
    // Reconnect periodically to revalidate session and organisation membership.
    const expiry = setTimeout(() => peer.terminate(), 300000);
    peer.on("error", () => peer.terminate());
    peer.on("pong", () => { if (this.peers.has(peer)) this.peers.set(peer,true); });
    peer.once("close", () => {
      clearTimeout(timeout); clearTimeout(expiry);
      this.peers.delete(peer);
      room?.delete(peer);
      if (room && !room.size) this.rooms.delete(thread);
    });
    peer.on("message", async (raw: Buffer) => {
      if (started) return peer.terminate();
      started = true;
      try {
        const input = JSON.parse(raw.toString());
        if (typeof input.ticket !== "string" || !/^[a-f0-9]{64}$/.test(input.ticket)) return peer.terminate();
        thread = await this.chat.redeem(input.ticket);
        if (!this.peers.has(peer) || peer.readyState !== 1) return;
        clearTimeout(timeout);
        room = this.rooms.get(thread) ?? new Set();
        this.rooms.set(thread,room);
        room.add(peer);
        peer.send('{"type":"ready"}');
      } catch { peer.terminate(); }
    });
  }

  private listen() {
    const { Client } = require("pg");
    const client = new Client({
      host: this.config.get("POSTGRES_HOST","localhost"), port: Number(this.config.get("POSTGRES_PORT",5432)),
      user: this.config.get("POSTGRES_USER","clingo"), password: this.config.get("POSTGRES_PASSWORD","clingo"),
      database: this.config.get("POSTGRES_DB","clingo"), connectionTimeoutMillis: 5000, keepAlive: true
    });
    this.listener = client;
    const disconnected = () => {
      if (this.listener !== client || this.stopped) return;
      this.listener = undefined;
      this.ready = false;
      for (const peer of this.peers.keys()) peer.terminate();
      void client.end().catch(() => {});
      this.log.warn("Utracono połączenie powiadomień czatu. Ponawiam połączenie.");
      this.retry = setTimeout(() => this.listen(), 2000);
    };
    client.on("error", disconnected);
    client.on("end", disconnected);
    client.on("notification", ({ payload }: { payload: string }) => {
      for (const peer of this.rooms.get(payload) ?? []) {
        if (peer.readyState !== 1) continue;
        if (peer.bufferedAmount > 8192) peer.terminate();
        else peer.send('{"type":"changed"}');
      }
    });
    void client.connect().then(() => client.query("LISTEN clingo_thread_changed")).then(() => {
      if (this.listener === client && !this.stopped) this.ready = true;
    }).catch(disconnected);
  }

  async onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.retry); clearInterval(this.heartbeat);
    for (const peer of this.peers.keys()) peer.terminate();
    await this.listener?.end().catch(() => {});
  }
}
