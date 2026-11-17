"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

type Announcement = {
  id: string;
  title: string;
  body: string;
  created_at: string;
};

const columns = "id, title, body, created_at";
const field = "mt-1 w-full rounded-lg border p-2";
const button = "rounded-lg border px-3 py-2 disabled:opacity-50";

export default function Announcements({
  genreId,
  isCreator,
}: {
  genreId: string;
  isCreator: boolean;
}) {
  const [items, setItems] = useState<Announcement[]>([]);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    async function load() {
      const { data, error } = await createClient()
        .from("wis_announcements")
        .select(columns)
        .eq("genre_id", genreId)
        .order("created_at", { ascending: false })
        .order("id");

      if (error) throw error;
      if (cancelled) return;

      setItems(data ?? []);
      setLoaded(true);
    }

    load()
      .catch(() => {
        if (!cancelled) {
          setNotice("連絡事項を取得できませんでした。一覧を更新してね。");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [genreId, refresh]);

  async function saveAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isCreator || saving || loading || !loaded) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const title = String(fields.get("title") ?? "").trim();
    const body = String(fields.get("body") ?? "").trim();

    if (!title || !body) {
      setNotice("タイトルと本文を入力してね。");
      return;
    }

    if (title.length > 100 || body.length > 5000) {
      setNotice("タイトルは100文字、本文は5000文字以内にしてね。");
      return;
    }

    setSaving(true);
    setNotice("");

    try {
      const table = createClient().from("wis_announcements");

      const query = editing
        ? table
            .update({ title, body })
            .eq("id", editing.id)
            .eq("genre_id", genreId)
        : table.insert({ genre_id: genreId, title, body });

      const { error } = await query.select(columns).single();
      if (error) throw error;

      form.reset();
      setEditing(null);
      setNotice(editing ? "連絡事項を変更しました。" : "連絡事項を投稿しました。");
      setLoading(true);
      setRefresh((value) => value + 1);
    } catch {
      setNotice(
        "保存を確認できませんでした。再投稿する前に「一覧を更新」で確認してね。"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">このジャンルの連絡事項</h2>
        <button
          type="button"
          className={button}
          disabled={loading || saving}
          onClick={() => {
            setNotice("");
            setLoading(true);
            setRefresh((value) => value + 1);
          }}
        >
          {loading ? "読み込み中…" : "一覧を更新"}
        </button>
      </div>

      <p role="status">{notice}</p>

      {loaded && !loading && items.length === 0 && (
        <p>まだ連絡事項はありません。</p>
      )}

      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.id} className="space-y-2 rounded-lg border p-3">
            <h3 className="break-words font-bold">{item.title}</h3>
            <p className="text-sm">
              投稿日時：
              {new Date(item.created_at).toLocaleString("ja-JP", {
                timeZone: "Asia/Tokyo",
              })}
            </p>
            <p className="whitespace-pre-wrap break-words">{item.body}</p>

            {isCreator && (
              <button
                type="button"
                className={button}
                disabled={saving || loading}
                onClick={() => {
                  setEditing(item);
                  setNotice("");
                }}
              >
                この連絡事項を編集
              </button>
            )}
          </li>
        ))}
      </ul>

      {isCreator && (
        <form
          key={editing?.id ?? "new"}
          onSubmit={saveAnnouncement}
          className="border-t pt-4"
        >
          <fieldset
            disabled={saving || loading || !loaded}
            className="grid gap-3"
          >
            <h3 className="font-bold">
              {editing ? "連絡事項を編集" : "新しい連絡事項を投稿"}
            </h3>

            <label>
              タイトル
              <input
                name="title"
                className={field}
                defaultValue={editing?.title ?? ""}
                maxLength={100}
                placeholder="例：次回の持ち物"
                required
              />
            </label>

            <label>
              本文
              <textarea
                name="body"
                className={field}
                defaultValue={editing?.body ?? ""}
                maxLength={5000}
                rows={4}
                placeholder="メンバーへの連絡を書いてね"
                required
              />
            </label>

            <button
              type="submit"
              className="rounded-lg bg-blue-600 p-2 text-white disabled:opacity-50"
            >
              {saving ? "保存中…" : editing ? "変更を保存" : "投稿する"}
            </button>

            {editing && (
              <button
                type="button"
                className={button}
                onClick={() => {
                  setEditing(null);
                  setNotice("");
                }}
              >
                編集をやめる
              </button>
            )}
          </fieldset>
        </form>
      )}
    </section>
  );
}