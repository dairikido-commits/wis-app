"use client";

import { useState } from "react";
import { createClient } from "../../lib/supabase/client";

type AttendanceRow = {
  user_id: string;
  display_name: string;
  member_role: string;
  status: string | null;
  reason: string | null;
};

export default function AttendanceList({
  practiceId,
}: {
  practiceId: string;
}) {
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function loadAnswers() {
    if (loading) return;

    setLoading(true);
    setMessage("");
    setLoaded(false);
    setRows([]);

    try {
      const { data, error } = await createClient().rpc(
        "wis_attendance_list",
        { target_practice_id: practiceId }
      );

      if (error) throw error;

      setRows(data ?? []);
      setLoaded(true);
    } catch {
      setMessage("一覧を取得できませんでした。ログイン状態と権限を確認してね。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-4 border-t pt-3">
      <h3 className="font-bold">メンバーの出欠</h3>

      <button
        type="button"
        disabled={loading}
        onClick={loadAnswers}
        className="mt-2 rounded-lg border px-3 py-2"
      >
        {loading
          ? "読み込み中…"
          : loaded
            ? "一覧を更新"
            : "出欠一覧を表示"}
      </button>

      <p role="status">{message}</p>

      {loaded && (
        <>
          <p className="mt-2">
            回答済み {rows.filter((row) => row.status !== null).length}
            ／{rows.length}人
          </p>

          <ul className="mt-2 grid gap-2">
            {rows.map((row) => (
              <li key={row.user_id} className="rounded-lg border p-3">
                <p className="break-all font-bold">
                  {row.display_name || `名前未登録（${row.user_id}）`}
                  {row.member_role === "creator" && "［創作者］"}
                </p>
                <p>{row.status ?? "未回答"}</p>
                {row.reason && (
                  <p className="whitespace-pre-wrap break-words">
                    理由：{row.reason}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}