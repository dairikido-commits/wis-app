"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

const choices = ["出席", "遅刻", "早退", "欠席"] as const;
type Status = (typeof choices)[number];
type Answer = { status: Status; reason: string };

export default function AttendanceForm({
  practiceId,
}: {
  practiceId: string;
}) {
  const [userId, setUserId] = useState("");
  const [status, setStatus] = useState<Status | "">("");
  const [reason, setReason] = useState("");
  const [saved, setSaved] = useState<Answer | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const db = createClient();
      const { data: auth, error: authError } = await db.auth.getUser();

      if (authError || !auth.user) {
        throw new Error("ログインを確認できませんでした。");
      }

      const { data, error } = await db
        .from("wis_attendance")
        .select("status, reason")
        .eq("practice_id", practiceId)
        .eq("user_id", auth.user.id)
        .maybeSingle();

      if (error) throw error;
      if (cancelled) return;

      setUserId(auth.user.id);
      setSaved(data);
      setStatus(data?.status ?? "");
      setReason(data?.reason ?? "");
    }

    load()
      .catch(() => {
        if (!cancelled) {
          setMessage("回答を読み込めませんでした。再読み込みしてね。");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [practiceId]);

  async function saveAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || saving) return;

    if (!status) {
      setMessage("出欠を選んでね。");
      return;
    }

    const answerReason = status === "出席" ? "" : reason.trim();

    if (status !== "出席" && !answerReason) {
      setMessage("遅刻・早退・欠席の場合は理由を入力してね。");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const db = createClient();
      const { data: auth, error: authError } = await db.auth.getUser();

      if (authError || auth.user?.id !== userId) {
        setMessage("ログイン状態を確認して、ページを再読み込みしてね。");
        return;
      }

      const { data, error } = await db
        .from("wis_attendance")
        .upsert(
          {
            practice_id: practiceId,
            user_id: userId,
            status,
            reason: answerReason,
          },
          { onConflict: "practice_id,user_id" }
        )
        .select("status, reason")
        .single();

      if (error) throw error;

      setSaved(data);
      setReason(data.reason);
      setMessage("出欠を保存しました。");
    } catch {
      setMessage("保存を確認できませんでした。再読み込みして回答を確認してね。");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="mt-3">出欠を読み込み中…</p>;
  }

  if (!userId) {
    return <p className="mt-3" role="status">{message}</p>;
  }

  return (
    <form onSubmit={saveAnswer} className="mt-4 border-t pt-3">
      <fieldset disabled={saving} className="grid gap-3">
        <legend className="mb-2 font-bold">自分の出欠</legend>

        <div className="flex flex-wrap gap-3">
          {choices.map((choice) => (
            <label key={choice}>
              <input
                type="radio"
                name="status"
                value={choice}
                checked={status === choice}
                onChange={() => {
                  setStatus(choice);
                  setMessage("");
                }}
                required
              />{" "}
              {choice}
            </label>
          ))}
        </div>

        {status && status !== "出席" && (
          <label>
            理由（必須）
            <textarea
              className="mt-1 w-full rounded-lg border p-2"
              rows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
            />
          </label>
        )}

        <button
          type="submit"
          className="rounded-lg bg-blue-600 p-2 text-white disabled:opacity-50"
        >
          {saving ? "保存中…" : "出欠を保存"}
        </button>
      </fieldset>

      <p className="mt-2">保存済みの回答：{saved?.status ?? "未回答"}</p>
      {saved && saved.status !== "出席" && <p>理由：{saved.reason}</p>}
      <p role="status">{message}</p>
    </form>
  );
}