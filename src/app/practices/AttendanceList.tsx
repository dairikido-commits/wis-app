"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";

type AttendanceRow = {
  user_id: string;
  display_name: string;
  member_role: string;
  status: string | null;
  reason: string | null;
};

const attendanceOrder = ["出席", "早退", "遅刻", "欠席"];
const nameOrder = new Intl.Collator("ja", { numeric: true });

function statusRank(status: AttendanceRow["status"]) {
  const index = status === null ? -1 : attendanceOrder.indexOf(status);
  return index === -1 ? attendanceOrder.length : index;
}

function compareAttendance(a: AttendanceRow, b: AttendanceRow) {
  const byStatus = statusRank(a.status) - statusRank(b.status);
  if (byStatus !== 0) return byStatus;

  const aName = (a.display_name ?? "").normalize("NFKC").trim();
  const bName = (b.display_name ?? "").normalize("NFKC").trim();
  const aNumber = aName.match(/^\d+/)?.[0];
  const bNumber = bName.match(/^\d+/)?.[0];

  if (aNumber && !bNumber) return -1;
  if (!aNumber && bNumber) return 1;
  return nameOrder.compare(aName, bName);
}

export default function AttendanceList({
  practiceId,
  revision,
}: {
  practiceId: string;
  revision: number;
}) {
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const [opened, setOpened] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!opened) return;
    let active = true,
      pending = false;
    async function load() {
      if (pending || document.hidden) return;
      pending = true;
      setLoading(true);
      try {
        const { data, error } = await createClient().rpc("wis_roster_v2", {
          practice_arg: practiceId,
        });
        if (error || !Array.isArray(data)) throw error;
        if (active) {
          setRows([...data].sort(compareAttendance));
          setLoaded(true);
          setMessage("");
        }
      } catch {
        if (active) {
          setLoaded(false);
          setRows([]);
          setMessage("出欠一覧を取得できませんでした。");
        }
      } finally {
        pending = false;
        if (active) setLoading(false);
      }
    }
    void load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [opened, practiceId, revision, refresh]);

  return (
    <section className="mt-4 border-t pt-3">
      <h3 className="font-bold">メンバーの出欠</h3>

      <button
        type="button"
        disabled={loading}
        onClick={() => {
          setOpened(true);
          setRefresh((v) => v + 1);
        }}
        className="mt-2 rounded-lg border px-3 py-2"
      >
        {loading ? "読み込み中…" : loaded ? "一覧を更新" : "出欠一覧を表示"}
      </button>

      <p role="status">{message}</p>

      {loaded && (
        <>
          <p className="mt-2">
            回答済み {rows.filter((row) => row.status !== null).length}／
            {rows.length}人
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
