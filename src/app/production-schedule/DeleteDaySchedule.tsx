"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "../../lib/supabase/client";
import { button, field } from "../practices/schedule";

type Preview = {
  practices: number;
  events: number;
  answers: number;
  checkins: number;
  token: string;
};

type Confirmation = Preview & { show: string; date: string };

function DeleteConfirmation({
  target,
  busy,
  onCancel,
  onConfirm,
}: {
  target: Confirmation;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="一括削除の確認"
      aria-describedby="day-delete-warning"
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(94vw,32rem)] overflow-y-auto rounded-xl border bg-white p-5 text-black backdrop:bg-black/45"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h2 className="text-lg font-bold">一括削除の確認</h2>
      <p className="mt-2 font-semibold">
        {target.show}｜{target.date.replaceAll("-", "/")}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-3">
        <dt>通常コマ</dt>
        <dd>{target.practices}件</dd>
        <dt>バミリなどの予定</dt>
        <dd>{target.events}件</dd>
        <dt>出欠回答</dt>
        <dd>{target.answers}件</dd>
        <dt>来場記録</dt>
        <dd>{target.checkins}件</dd>
      </dl>
      <p
        id="day-delete-warning"
        className="mt-3 text-sm font-semibold text-red-800"
      >
        上記の予定と出欠記録を削除します。元には戻せません。
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          autoFocus
          disabled={busy}
          className={button}
          onClick={onCancel}
        >
          キャンセル
        </button>
        <button
          type="button"
          disabled={busy}
          className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white disabled:opacity-50"
          onClick={onConfirm}
        >
          {busy ? "削除中…" : "一括削除する"}
        </button>
      </div>
    </dialog>
  );
}

export default function DeleteDaySchedule({
  date,
  shows,
  onDeleted,
}: {
  date: string;
  shows: string[];
  onDeleted: () => void;
}) {
  const [show, setShow] = useState(shows[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const pending = useRef(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  async function request(target?: Confirmation) {
    if (pending.current || !show) return;
    pending.current = true;
    setBusy(true);
    setNotice("");
    const db = createClient();
    const params = {
      show_arg: target?.show ?? show,
      date_arg: target?.date ?? date,
    };
    try {
      if (target) {
        const { error } = await db.rpc("wis_remove_day_schedule", {
          ...params,
          confirm_arg: target.token,
        });
        if (error) throw error;
        onDeleted();
        if (active.current)
          setNotice(`${target.show}の${target.date}のコマ割りを削除しました。`);
        return;
      }

      const { data, error } = await db.rpc("wis_remove_day_schedule", params);
      if (error) throw error;
      if (!active.current) return;
      const preview = data as Preview;
      if (!preview || typeof preview.token !== "string")
        throw new Error("削除対象を確認できませんでした。");
      if (preview.practices + preview.events === 0) {
        setNotice("この公演・日付に削除する予定はありません。");
        return;
      }
      setConfirmation({ ...preview, show, date });
    } catch (error) {
      if (!active.current) return;
      const message =
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "P0001" &&
        "message" in error &&
        typeof error.message === "string"
          ? error.message
          : "削除を確認できませんでした。時間割を確認し、もう一度お試しください。";
      setNotice(message);
    } finally {
      pending.current = false;
      if (active.current) {
        if (target) setConfirmation(null);
        setBusy(false);
      }
    }
  }

  return (
    <details className="space-y-3 rounded-xl border p-3">
      <summary>この日のコマ割りを一括削除</summary>
      <p>削除する日付 {date.replaceAll("-", "/")}</p>
      <label className="block">
        削除する公演
        <select
          className={field}
          value={show}
          disabled={busy}
          onChange={(e) => {
            setShow(e.target.value);
            setNotice("");
          }}
        >
          {shows.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={busy || !show}
        className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white disabled:opacity-50"
        onClick={() => void request()}
      >
        {busy ? "確認中…" : "削除内容を確認"}
      </button>
      <p role="status">{notice}</p>
      {confirmation && (
        <DeleteConfirmation
          target={confirmation}
          busy={busy}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => void request(confirmation)}
        />
      )}
    </details>
  );
}
