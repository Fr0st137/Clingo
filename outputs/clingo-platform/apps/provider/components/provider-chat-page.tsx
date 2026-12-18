"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useMessaging } from "../../../shared/use-messaging";
import { ProviderShell } from "./provider-shell";

const chatAsset = (name: string) => `/figma-assets/chat/${name}`;
const minuteFormat = new Intl.NumberFormat("pl-PL", { style: "unit", unit: "minute" });
const hourFormat = new Intl.NumberFormat("pl-PL", { style: "unit", unit: "hour" });
const dayFormat = new Intl.NumberFormat("pl-PL", { style: "unit", unit: "day", unitDisplay: "long" });
const dateFormat = new Intl.DateTimeFormat("pl-PL", { dateStyle: "short" });

type Chat = ReturnType<typeof useMessaging>;

function messageTime(timestamp: string) {
  const date = new Date(timestamp);
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return "przed chwilą";
  if (minutes < 60) return minuteFormat.format(minutes);
  if (minutes < 1440) return hourFormat.format(Math.floor(minutes / 60));
  if (minutes < 10080) return dayFormat.format(Math.floor(minutes / 1440));
  return dateFormat.format(date);
}

function ConversationPanel({ chat, name, controls }: { chat: Chat; name?: string; controls?: ReactNode }) {
  const selected = chat.threads.find(thread => thread.id === chat.id);
  const [unassignedDraft, setUnassignedDraft] = useState("");
  const draft = chat.id ? chat.draft : unassignedDraft;
  useEffect(() => {
    if (chat.id && unassignedDraft) {
      chat.setDraft(unassignedDraft);
      setUnassignedDraft("");
    }
  }, [chat.id, chat.setDraft, unassignedDraft]);

  return (
    <section className="conversation-panel" aria-label="Rozmowa">
      <header className="conversation-header">
        <img src={chatAsset("client-avatar.png")} alt="" />
        <strong>{name || selected?.name || "Czat"}</strong>
        {controls}
      </header>
      <div className="messages-list" ref={chat.viewport} onScroll={chat.scroll} aria-label="Historia wiadomości">
        {chat.error && <p className="chat-state" role="alert">{chat.error}</p>}
        {!name && !chat.listLoading && !chat.id && (
          <p className="chat-state">Do wysłania wiadomości potrzebujesz odbiorcy z kontem Clingo. <a href="/clients">Otwórz kartotekę klientów</a> i wybierz ikonę czatu przy kliencie.</p>
        )}
        {!chat.error && (chat.listLoading || chat.historyLoading) && <p className="chat-state" role="status">Wczytywanie rozmowy…</p>}
        {!chat.error && !chat.listLoading && !chat.historyLoading && (chat.id || chat.threads.length > 0) && chat.messages.length === 0 && (
          <p className="chat-state">{chat.id ? "Napisz pierwszą wiadomość." : "Wybierz rozmowę z listy klientów."}</p>
        )}
        {chat.messages.map(message => (
          <div className={`message-row is-${message.mine ? "provider" : "client"}`} key={message.seq} data-message-seq={message.seq}>
            {!message.mine && <img src={chatAsset("client-avatar.png")} alt="" />}
            <p>{message.body}</p>
          </div>
        ))}
      </div>
      <form className="message-composer" onSubmit={event => {
        event.preventDefault();
        void chat.send();
      }}>
        <button type="button" className="composer-icon" disabled aria-label="Dodaj obraz" title="Załączniki są niedostępne">
          <img src={chatAsset("add-image.svg")} alt="" />
        </button>
        <div className="message-input">
          <input
            aria-label="Wiadomość"
            placeholder="Aa"
            maxLength={4000}
            disabled={chat.busy}
            value={draft}
            onChange={event => chat.id ? chat.setDraft(event.target.value) : setUnassignedDraft(event.target.value)}
          />
          <button type="button" className="composer-icon" disabled aria-label="Emoji" title="Emoji możesz wpisać z klawiatury">
            <img src={chatAsset("smile.svg")} alt="" />
          </button>
        </div>
        <button type="submit" className="composer-icon" aria-label="Wyślij" disabled={!chat.id || !chat.draft.trim() || chat.busy}>
          <img src={chatAsset("send.svg")} alt="" />
        </button>
      </form>
    </section>
  );
}

function ConversationList({ chat }: { chat: Chat }) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase("pl-PL");
  const conversations = chat.threads.filter(thread => (thread.name ?? "").toLocaleLowerCase("pl-PL").includes(query));

  return (
    <aside className="conversation-list" aria-label="Lista rozmów">
      <label className="conversation-search">
        <img src={chatAsset("search.svg")} alt="" />
        <input type="search" aria-label="Szukaj klientów" placeholder="Szukaj klientów" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <div className="conversation-cards">
        {!chat.listLoading && conversations.length === 0 && (!chat.error || chat.threads.length > 0) && (
          <p className="chat-state" role="status">{query ? "Brak wyników wyszukiwania." : "Brak rozmów z klientami."}</p>
        )}
        {conversations.map(conversation => (
          <button type="button" className="conversation-card" key={conversation.id} aria-pressed={chat.id === conversation.id} onClick={() => chat.select(conversation.id)}>
            <img src={chatAsset("client-avatar.png")} alt="" />
            <span className="conversation-card-copy">
              <strong>{conversation.name}{conversation.unread && <span className="conversation-unread" role="img" aria-label="Nieprzeczytane wiadomości" />}</strong>
              <span className="conversation-preview">
                {conversation.preview ? <>
                  <span>{conversation.preview_mine ? "Ty: " : ""}{conversation.preview}</span>
                  <time dateTime={conversation.updated_at}>· {messageTime(conversation.updated_at)}</time>
                </> : "Brak wiadomości"}
              </span>
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}

export function ClientChatPopup({ contactPath, name, onClose }: { contactPath: string; name: string; onClose: () => void }) {
  const chat = useMessaging("provider", contactPath);
  const [expanded, setExpanded] = useState(false);
  return <div className={`client-chat-popup${expanded ? " is-expanded" : ""}`} role="dialog" aria-label={`Rozmowa z klientem: ${name}`}>
    <ConversationPanel chat={chat} name={name} controls={<div className="client-chat-controls">
      <button type="button" aria-label={expanded ? "Zmniejsz rozmowę" : "Powiększ rozmowę"} aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>⛶</button>
      <button type="button" aria-label="Zamknij rozmowę" onClick={onClose}>×</button>
    </div>} />
  </div>;
}

function ProviderChatContent() {
  const chat = useMessaging("provider");

  return <div className="chat-content"><ConversationPanel chat={chat} /><ConversationList chat={chat} /></div>;
}

export function ProviderChatPage() {
  return (
    <ProviderShell active="Chat" figmaNode="2173:2149" live>
      <ProviderChatContent />
    </ProviderShell>
  );
}
