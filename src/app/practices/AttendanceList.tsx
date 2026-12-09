"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "../../lib/supabase/client";

type AttendanceRow = {
  user_id: string;
  display_name: string;
  member_role: string;
  is_assistant?: boolean;
  status: string | null;
  reason: string | null;
  actual_status: ActualStatus | null;
};

const actualOptions = ["出席", "早退", "遅刻", "欠席"] as const;
type ActualStatus = (typeof actualOptions)[number];

const attendanceOrder = ["出席", "早退", "未回答", "遅刻", "欠席"] as const;
const nameOrder = new Intl.Collator("ja", { numeric: true });

function nameKey(row: AttendanceRow) {
  return (row.display_name ?? "").normalize("NFKC").trim();
}

function groupByNumber(rows: AttendanceRow[]) {
  const groups = new Map<string, AttendanceRow[]>();
  for (const row of rows) {
    const number =
      nameKey(row)
        .match(/^\d+/)?.[0]
        .replace(/^0+(?=\d)/, "") ?? "";
    const group = groups.get(number) ?? [];
    group.push(row);
    groups.set(number, group);
  }
  return [...groups.entries()].sort(([a], [b]) => {
    if (!a) return 1;
    if (!b) return -1;
    return nameOrder.compare(a, b);
  });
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
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const savingRef = useRef(false);
  const checkVersion = useRef(0);

  async function saveActual(memberId: string, actual: ActualStatus) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveMessage("");
    try {
      const { error } = await createClient().rpc("wis_set_practice_actual", {
        practice_arg: practiceId,
        member_arg: memberId,
        actual_arg: actual,
      });
      if (error) throw error;
      checkVersion.current++;
      setRows((list) =>
        list.map((row) =>
          row.user_id === memberId ? { ...row, actual_status: actual } : row,
        ),
      );
      setRefresh((v) => v + 1);
    } catch {
      setSaveMessage(
        "実際の出欠を保存できませんでした。一覧を更新して確認してください。",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const [opened, setOpened] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!opened) return;
    let active = true,
      pending = false;
    async function load() {
      if (pending || savingRef.current || document.hidden) return;
      pending = true;
      const version = checkVersion.current;
      setLoading(true);
      try {
        const { data, error } = await createClient().rpc(
          "wis_roster_with_checkins",
          {
            practice_arg: practiceId,
          },
        );
        if (error || !Array.isArray(data)) throw error;
        if (active && version === checkVersion.current) {
          setRows(data);
          setLoaded(true);
          setMessage("");
        }
      } catch {
        if (active && version === checkVersion.current) {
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

      <p role="status">{message || saveMessage}</p>

      {loaded && (
        <>
          <p className="mt-2">
            回答済み {rows.filter((row) => row.status !== null).length}／
            {rows.length}人
          </p>

          <p className="text-sm">
            名前の下のボタンを押すと、実際の出欠が保存されます。
          </p>
          <p>
            実際の出欠を記録済み{" "}
            {rows.filter((row) => row.actual_status).length}／{rows.length}人
          </p>
          {rows.length === 0 && <p>メンバーがいません。</p>}
          <div className="mt-3 grid gap-4">
            {attendanceOrder.map((status) => {
              const matching = rows.filter(
                (row) => (row.status ?? "未回答") === status,
              );
              if (!matching.length) return null;
              return (
                <section key={status} className="grid gap-2">
                  <h4 className="font-bold">
                    {status}（{matching.length}人）
                  </h4>
                  {groupByNumber(matching).map(([number, group]) => (
                    <div key={number} className="rounded-lg border p-2">
                      <h5 className="px-2 pb-1 text-sm font-bold">
                        {number || "番号なし"}
                      </h5>
                      <ul className="grid divide-y">
                        {group
                          .sort((a, b) =>
                            nameOrder.compare(nameKey(a), nameKey(b)),
                          )
                          .map((row) => (
                            <li key={row.user_id} className="px-2 py-2">
                              <p className="break-all font-semibold">
                                {row.display_name ||
                                  `名前未登録（${row.user_id}）`}
                                {row.member_role === "creator" &&
                                  (row.is_assistant
                                    ? "（アシスタント）"
                                    : "（創作者）")}
                              </p>
                              <fieldset className="mt-1">
                                <legend className="text-sm">
                                  実際の出欠
                                  <span className="sr-only">
                                    （{row.display_name || row.user_id}）
                                  </span>
                                  ・{row.actual_status ?? "未記録"}
                                </legend>
                                <div className="mt-1 grid grid-cols-4 gap-1">
                                  {actualOptions.map((option) => {
                                    const selected =
                                      row.actual_status === option;
                                    return (
                                      <button
                                        key={option}
                                        type="button"
                                        aria-pressed={selected}
                                        disabled={saving}
                                        className={`min-h-11 rounded-lg border px-1 py-1 text-sm font-semibold transition-colors ${selected ? "bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-800 hover:border-violet-500 hover:bg-violet-50"}`}
                                        onClick={() => {
                                          if (!selected)
                                            void saveActual(
                                              row.user_id,
                                              option,
                                            );
                                        }}
                                      >
                                        {option}
                                      </button>
                                    );
                                  })}
                                </div>
                              </fieldset>
                              {row.reason && (
                                <p className="ml-8 whitespace-pre-wrap break-words text-sm">
                                  理由：{row.reason}
                                </p>
                              )}
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
