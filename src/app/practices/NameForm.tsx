"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

export default function NameForm({ genreId }: { genreId: string }) {
  const [name, setName] = useState("");
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadName() {
      const db = createClient();
      const { data: auth, error: authError } = await db.auth.getUser();

      if (authError || !auth.user) {
        throw new Error("ログインを確認できませんでした。");
      }

      const { data, error } = await db
        .from("wis_genre_members")
        .select("display_name")
        .eq("genre_id", genreId)
        .eq("user_id", auth.user.id)
        .single();

      if (error) throw error;
      if (cancelled) return;

      setUserId(auth.user.id);
      setName(data.display_name);
    }

    loadName()
      .catch(() => {
        if (!cancelled) {
          setMessage("名前を読み込めませんでした。再読み込みしてね。");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [genreId]);

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || saving) return;

    const trimmedName = name.trim();

    if (!trimmedName || trimmedName.length > 60) {
      setMessage("名前を1〜60文字で入力してね。");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const db = createClient();
      const { data: auth, error: authError } = await db.auth.getUser();

      if (authError || auth.user?.id !== userId) {
        setMessage("ログイン状態を確認して、再読み込みしてね。");
        return;
      }

      const { data, error } = await db
        .from("wis_genre_members")
        .update({ display_name: trimmedName })
        .eq("genre_id", genreId)
        .eq("user_id", userId)
        .select("display_name")
        .single();

      if (error) throw error;

      setName(data.display_name);
      setMessage("名前を保存しました。");
    } catch {
      setMessage("保存を確認できませんでした。再読み込みして確認してね。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={saveName}
      className="space-y-2 rounded-lg border p-3"
    >
      <label className="block">
        このジャンルで表示する自分の名前
        <input
          className="mt-1 w-full rounded-lg border p-2"
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={loading || saving || !userId}
          maxLength={60}
          required
        />
      </label>

      <button
        type="submit"
        disabled={loading || saving || !userId}
        className="rounded-lg border px-3 py-2 disabled:opacity-50"
      >
        {loading ? "読み込み中…" : saving ? "保存中…" : "名前を保存"}
      </button>

      <p role="status">{message}</p>
    </form>
  );
}