"use client";
import { useState } from "react";
import { createClient } from "../../lib/supabase/client";
import { button, field, type Slot, type Status } from "./schedule";

export default function AttendanceForm({
  slot,
  backs,
  onSaved,
}: {
  slot: Slot;
  backs: Slot[];
  onSaved: () => void;
}) {
  const [status, setStatus] = useState<Status | "">(slot.status ?? "");
  const [reason, setReason] = useState(slot.reason ?? "");
  const [both, setBoth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  if (slot.auto_fronts)
    return (
      <p className="rounded-lg border p-3">
        欠席（自動）｜表コマかぶりのため欠席
        <br />
        優先する表コマ：{slot.auto_fronts}
        。表コマの回答や日時が変わると再計算します。
      </p>
    );
  async function save(value: Status | null) {
    if (busy) return;
    if (value && value !== "出席" && !reason.trim()) {
      setNotice("遅刻・早退・欠席には理由を入力してね。");
      return;
    }
    setBusy(true);
    try {
      const { error } = await createClient().rpc("wis_answer_v2", {
        practice_arg: slot.id,
        status_arg: value,
        reason_arg: value && value !== "出席" ? reason.trim() : "",
        paired_ids: value === "欠席" && both ? backs.map((p) => p.id) : [],
      });
      if (error) throw error;
      setNotice(value ? "回答を保存しました。" : "回答を取り消しました。");
      onSaved();
    } catch {
      setNotice("保存を確認できませんでした。再読み込みして確認してください。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (status) void save(status);
      }}
    >
      <fieldset disabled={busy} className="grid gap-3 border-t pt-3">
        <legend className="font-bold">
          自分の出欠：{slot.status ?? "未回答"}
        </legend>
        <div className="flex flex-wrap gap-3">
          {(["出席", "遅刻", "早退", "欠席"] as const).map((s) => (
            <label key={s}>
              <input
                required
                name="answer"
                type="radio"
                checked={status === s}
                onChange={() => setStatus(s)}
              />{" "}
              {s}
            </label>
          ))}
        </div>
        {status && status !== "出席" && (
          <label>
            理由（必須）
            <textarea
              className={field}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </label>
        )}
        {backs.length > 0 &&
          (status === "欠席" ? (
            <label>
              <input
                type="checkbox"
                checked={both}
                onChange={(e) => setBoth(e.target.checked)}
              />{" "}
              重なる裏コマ（{backs.map((p) => p.genre_name).join("・")}
              ）にも同じ理由で欠席を保存
            </label>
          ) : (
            <p className="text-sm">
              出席・遅刻・早退を保存すると、
              {backs.map((p) => p.genre_name).join("・")}
              の裏コマは自動で欠席になります。
            </p>
          ))}
        <button className="rounded-lg bg-blue-600 p-2 text-white">
          出欠を保存
        </button>
        {slot.status && (
          <button
            type="button"
            className={button}
            onClick={() => {
              if (window.confirm("この回答を取り消して未回答に戻しますか？"))
                void save(null);
            }}
          >
            回答を取り消す
          </button>
        )}
      </fieldset>
      <p role="status">{notice}</p>
    </form>
  );
}
