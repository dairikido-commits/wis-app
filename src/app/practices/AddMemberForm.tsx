"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

export default function AddMemberForm({
  genreId,
  showName,
  genreName,
}: {
  genreId: string;
  showName: string;
  genreName: string;
}) {
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get("email") ?? "").trim().toLowerCase();

    if (!email || email.length > 254) {
      setNotice("メールアドレスを確認してね。");
      return;
    }

    setSaving(true);
    setNotice("");

    try {
      const { data, error } = await createClient().rpc(
        "wis_add_genre_member",
        {
          target_genre_id: genreId,
          target_email: email,
        }
      );

      if (error) {
        if (error.code === "42501") {
          setNotice("このジャンルの創作者だけが追加できます。");
          return;
        }

        if (error.code === "P0001") {
          setNotice(
            "メール確認済みのアカウントが見つかりません。本人が登録したメールアドレスを確認してね。"
          );
          return;
        }

        if (error.code === "22023") {
          setNotice("メールアドレスを確認してね。");
          return;
        }

        throw error;
      }

      if (typeof data !== "string") {
        throw new Error("追加結果を確認できませんでした。");
      }

      form.reset();
      setNotice(data);
    } catch {
      setNotice(
        "追加を確認できませんでした。追加先のジャンルとメールアドレスを確認して、もう一度試してね。"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="rounded-xl border p-4">
      <summary className="cursor-pointer font-bold">
        このジャンルにコマ生を追加
      </summary>

      <form onSubmit={addMember} className="mt-3">
        <fieldset disabled={saving} className="grid gap-3">
          <p className="font-bold">
            追加先：{showName}／{genreName}
          </p>

          <p className="text-sm">
            追加する本人の登録メールアドレスを入力してね。
            追加後は、このジャンルの日程・連絡事項の閲覧と
            出欠回答ができるようになります。
          </p>

          <label>
            メールアドレス
            <input
              type="email"
              name="email"
              className="mt-1 w-full rounded-lg border p-2"
              placeholder="例：member-test@example.com"
              maxLength={254}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          </label>

          <button
            type="submit"
            className="rounded-lg bg-blue-600 p-2 text-white disabled:opacity-50"
          >
            {saving ? "追加中…" : "コマ生として追加"}
          </button>
        </fieldset>

        <p role="status" className="mt-2">
          {notice}
        </p>
      </form>
    </details>
  );
}