"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";

export default function AccountBar() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadAccount() {
      const { data, error } = await createClient().auth.getUser();

      if (error) throw error;

      if (!data.user) {
        window.location.replace("/login");
        return;
      }

      if (!cancelled) setEmail(data.user.email ?? "");
    }

    loadAccount()
      .catch(() => {
        if (!cancelled) {
          setMessage("アカウントを確認できませんでした。");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function logout() {
    if (busy) return;

    setBusy(true);
    setMessage("");

    try {
      const { error } = await createClient().auth.signOut({
        scope: "local",
      });

      if (error) throw error;

      window.location.replace("/login");
    } catch {
      setMessage(
        "ログアウトの完了を確認できませんでした。通信を確認して再度試してね。"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-2 rounded-lg border p-3 text-sm">
      <p className="break-all">
        {loading ? "アカウントを確認中…" : `ログイン中：${email || "確認できません"}`}
      </p>

      <button
        type="button"
        onClick={logout}
        disabled={busy || loading}
        className="rounded-lg border px-3 py-2 disabled:opacity-50"
      >
        {busy ? "ログアウト中…" : "ログアウト"}
      </button>

      {message && (
        <div role="status">
          <p>{message}</p>
          <a className="underline" href="/login">
            ログイン画面を開く
          </a>
        </div>
      )}
    </section>
  );
}