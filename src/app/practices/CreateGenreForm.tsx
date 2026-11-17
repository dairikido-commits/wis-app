"use client";

import { useId, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

type CreatedGenre = {
  id: string;
  show_name: string;
  genre_name: string;
};

export default function CreateGenreForm({
  shows,
  onCreated,
}: {
  shows: string[];
  onCreated: (genre: CreatedGenre) => void;
}) {
  const showListId = useId();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  async function createGenre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const showName = String(fields.get("show") ?? "").trim();
    const genreName = String(fields.get("genre") ?? "").trim();

    if (!showName || !genreName) {
      setNotice("公演名とジャンル名を入力してね。");
      return;
    }

    if (showName.length > 100 || genreName.length > 100) {
      setNotice("公演名とジャンル名は、それぞれ100文字以内にしてね。");
      return;
    }

    setSaving(true);
    setNotice("");

    try {
      const { data, error } = await createClient()
        .rpc("wis_create_genre", {
          target_show_name: showName,
          target_genre_name: genreName,
        })
        .single<CreatedGenre>();

      if (error) {
        if (error.code === "23505") {
          setNotice("この公演には同じ名前のジャンルがあります。");
          return;
        }

        if (error.code === "42501") {
          setNotice("創作者の権限が必要です。再読み込みして確認してね。");
          return;
        }

        if (error.code === "22023") {
          setNotice("公演名とジャンル名を確認してね。空白だけでは登録できません。");
          return;
        }

        throw error;
      }

      if (!data) throw new Error("作成結果を確認できませんでした。");

      form.reset();
      onCreated(data);
      setNotice(`「${data.show_name}／${data.genre_name}」を追加しました。`);
    } catch {
      setNotice(
        "作成を確認できませんでした。もう一度追加する前に、ページを再読み込みして選択肢を確認してね。"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="rounded-xl border p-4">
      <summary className="cursor-pointer font-bold">
        公演・ジャンルを追加
      </summary>

      <form onSubmit={createGenre} className="mt-3">
        <fieldset disabled={saving} className="grid gap-3">
          <p className="text-sm">
            既存の公演に追加するときは、同じ公演名を選ぶか入力してね。
            新しい公演名を入力すると、新しい公演として追加されます。
          </p>

          <label>
            公演名
            <input
              name="show"
              list={showListId}
              className="mt-1 w-full rounded-lg border p-2"
              placeholder="例：24春公演（テスト用）"
              maxLength={100}
              autoComplete="off"
              required
            />
          </label>

          <datalist id={showListId}>
            {shows.map((show) => (
              <option key={show} value={show} />
            ))}
          </datalist>

          <label>
            新しいジャンル名
            <input
              name="genre"
              className="mt-1 w-full rounded-lg border p-2"
              placeholder="例：動作確認用ジャンル"
              maxLength={100}
              required
            />
          </label>

          <button
            type="submit"
            className="rounded-lg bg-blue-600 p-2 text-white disabled:opacity-50"
          >
            {saving ? "作成中…" : "ジャンルを作成"}
          </button>
        </fieldset>

        <p role="status" className="mt-2">
          {notice}
        </p>
      </form>
    </details>
  );
}