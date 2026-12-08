"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

export default function LoginPage() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);

    if (url.searchParams.get("error") === "google") {
      setMessage(
        "Googleログインを完了できませんでした。もう一度試してね。"
      );
      window.history.replaceState(null, "", "/login");
    }
  }, []);

  async function loginWithGoogle() {
    if (loading) return;

    setLoading(true);
    setMessage("");

    try {
      const supabase = createClient();

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: {
            prompt: "select_account",
          },
          skipBrowserRedirect: true,
        },
      });

      if (error || !data.url) {
        setMessage(
          "Googleログインを開始できませんでした。設定と通信を確認してね。"
        );
        setLoading(false);
        return;
      }

      window.location.assign(data.url);
    } catch {
      setMessage(
        "接続できませんでした。少し待ってからもう一度試してね。"
      );
      setLoading(false);
    }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const form = new FormData(event.currentTarget);

    setLoading(true);
    setMessage("");

    try {
      const supabase = createClient();

      const { error } = await supabase.auth.signInWithPassword({
        email: String(form.get("email") ?? "").trim(),
        password: String(form.get("password") ?? ""),
      });

      if (error) {
        setMessage(
          "ログインできませんでした。入力内容を確認してね。"
        );
        return;
      }

      window.location.assign("/");
    } catch {
      setMessage(
        "接続できませんでした。少し待ってからもう一度試してね。"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="wis-shell wis-login space-y-4">
      <header className="wis-hero">
        <p className="wis-brand">W+I&amp;S</p>
        <h1>ログイン</h1>
      </header>

      <section className="grid gap-3">
        <button
          type="button"
          onClick={loginWithGoogle}
          disabled={loading}
          className="rounded-lg border p-3 disabled:opacity-50"
        >
          {loading ? "処理中…" : "Googleでログイン"}
        </button>

        <p className="text-sm">
          初めての方もGoogleアカウントで登録できます。
          ジャンルへの参加には、創作者によるメンバー追加が必要です。
        </p>
      </section>

      <form onSubmit={login} className="border-t pt-5">
        <fieldset disabled={loading} className="grid gap-4">
          <legend className="mb-3 font-bold">
            メール・パスワードでログイン
          </legend>

          <label className="grid gap-1">
            メールアドレス
            <input
              name="email"
              type="email"
              autoComplete="username"
              required
              className="rounded-lg border p-3"
            />
          </label>

          <label className="grid gap-1">
            パスワード
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="rounded-lg border p-3"
            />
          </label>

          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-blue-600 p-3 text-white disabled:opacity-50"
          >
            {loading ? "処理中…" : "ログイン"}
          </button>
        </fieldset>
      </form>

      <p role="status">{message}</p>
    </main>
  );
}