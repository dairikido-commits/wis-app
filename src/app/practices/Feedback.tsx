"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";
import { field, button, type Genre } from "./schedule";

type Person = { id: string; name: string | null };
type Message = { id: string; name: string; body: string; at: string };
type Thread = { id: string; people: Person[]; messages: Message[] };
type Inbox = { contacts: Person[]; threads: Thread[] };

function label(p: Person) {
  return p.name?.trim() || "名前未登録（" + p.id.slice(-6) + "）";
}

function Composer({
  genre,
  contacts,
  thread,
  onSent,
}: {
  genre: Genre;
  contacts: Person[];
  thread?: Thread;
  onSent: () => void;
}) {
  const [ids, setIds] = useState<string[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const retry = useRef<{ key: string; id: string } | null>(null);
  const creator = genre.role === "creator";
  async function send(e: FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    if (!body.trim() || (!thread && !ids.length)) {
      setNotice("宛先と本文を確認してください。");
      return;
    }
    pending.current = true;
    setBusy(true);
    setNotice("");
    const key = JSON.stringify([thread?.id, ids, body.trim()]);
    try {
      if (retry.current?.key !== key)
        retry.current = { key, id: crypto.randomUUID() };
      const { error } = await createClient().rpc("wis_feedback_send", {
        g: genre.id,
        draft: retry.current.id,
        body_arg: body.trim(),
        recipients: thread ? [] : ids,
        reply_to: thread?.id ?? null,
      });
      if (error) throw error;
      retry.current = null;
      setBody("");
      setIds([]);
      setNotice("送信しました。");
      onSent();
    } catch {
      setNotice("送信を確認できませんでした。会話を更新して確認してください。");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <form onSubmit={send}>
      <fieldset disabled={busy} className="grid gap-3">
        {!thread && (
          <fieldset className="grid gap-1">
            <legend className="font-bold">
              {creator ? "宛先のコマ生" : "宛先の創作者（複数選択可）"}
            </legend>
            {contacts.map((p) => (
              <label key={p.id}>
                <input
                  type={creator ? "radio" : "checkbox"}
                  name="recipient"
                  checked={ids.includes(p.id)}
                  onChange={(e) =>
                    setIds(
                      creator
                        ? [p.id]
                        : e.target.checked
                          ? [...ids, p.id]
                          : ids.filter((id) => id !== p.id),
                    )
                  }
                />{" "}
                {label(p)}
              </label>
            ))}
            {contacts.length === 0 && (
              <p>このジャンルに送信できる相手がいません。</p>
            )}
          </fieldset>
        )}
        <label>
          {thread ? "返信" : "新しいフィードバック"}
          <textarea
            className={field}
            rows={2}
            maxLength={2000}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        {!thread && ids.length > 0 && (
          <p className="text-sm">
            この会話を読める人：自分、
            {contacts
              .filter((p) => ids.includes(p.id))
              .map(label)
              .join("、")}
          </p>
        )}
        <button
          disabled={!thread && !ids.length}
          className="rounded-lg bg-blue-600 p-2 text-white disabled:opacity-50"
        >
          {busy ? "送信中…" : thread ? "参加者に返信" : "選んだ相手に送信"}
        </button>
        <p role="status">{notice}</p>
      </fieldset>
    </form>
  );
}

export default function Feedback({ genre }: { genre: Genre }) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const refresh = () => setRevision((n) => n + 1);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await createClient().rpc("wis_feedback_read", {
          g: genre.id,
        });
        if (error) throw error;
        if (active) {
          setInbox(data);
          setNotice("");
        }
      } catch {
        if (active) {
          setNotice("会話を読み込めませんでした。もう一度更新してください。");
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [genre.id, revision]);
  return (
    <section className="space-y-4 rounded-xl border p-4">
      <h2 className="text-xl font-bold">{genre.genre_name}のフィードバック</h2>
      <button type="button" className={button} onClick={refresh}>
        会話を更新
      </button>
      <p role="status">{notice || (!inbox ? "読み込み中…" : "")}</p>
      {inbox && (
        <>
          <Composer genre={genre} contacts={inbox.contacts} onSent={refresh} />
          <h3 className="font-bold">自分の会話</h3>
          {!inbox.threads.length && <p>まだ会話はありません。</p>}
          {inbox.threads.map((t) => (
            <details key={t.id} className="rounded-lg border p-3">
              <summary>
                {t.people.map(label).join("・")} ｜{" "}
                {t.messages[0].body.slice(0, 24)}
              </summary>
              <ol className="my-3 grid gap-3">
                {t.messages.map((m) => (
                  <li key={m.id} className="border-l-2 pl-3">
                    <strong>{m.name}</strong>{" "}
                    <small>
                      {new Date(m.at).toLocaleString("ja-JP", {
                        timeZone: "Asia/Tokyo",
                      })}
                    </small>
                    <p className="whitespace-pre-wrap">{m.body}</p>
                  </li>
                ))}
              </ol>
              <Composer
                genre={genre}
                contacts={[]}
                thread={t}
                onSent={refresh}
              />
            </details>
          ))}
        </>
      )}
    </section>
  );
}
