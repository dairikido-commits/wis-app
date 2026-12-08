"use client";
import { useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";
import {
  button,
  field,
  kindText,
  timeText,
  type Kind,
  type Slot,
} from "./schedule";

export default function PracticeEditor({
  genreId,
  slot,
  onDone,
}: {
  genreId: string;
  slot?: Slot;
  onDone: (message: string) => void;
}) {
  const [weekly, setWeekly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const read = (k: string) => String(data.get(k) ?? "").trim();
    if (read("start") >= read("end") || !read("place")) {
      setNotice("時間と場所を確認してください。");
      return;
    }
    setBusy(true);
    try {
      const { data: count, error } = await createClient().rpc(
        "wis_save_practices_v2",
        {
          genre_arg: genreId,
          practice_arg: slot?.id ?? null,
          date_arg: read("date"),
          until_arg: weekly ? read("until") : null,
          weekday_arg: weekly ? Number(read("weekday")) : null,
          start_arg: read("start"),
          end_arg: read("end"),
          place_arg: read("place"),
          kind_arg: read("kind"),
        },
      );
      if (error) throw error;
      form.reset();
      setWeekly(false);
      setNotice("");
      onDone(
        slot
          ? "変更を保存しました。"
          : count === 0
            ? "同じコマは登録済みです。"
            : count + "件の練習コマを登録しました。",
      );
    } catch (error) {
      setNotice(
        error && typeof error === "object" && "message" in error
          ? String(error.message)
          : "保存を確認できませんでした。",
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!slot || busy) return;
    setBusy(true);
    try {
      const db = createClient();
      const { data, error } = await db.rpc("wis_roster_v2", {
        practice_arg: slot.id,
      });
      if (error || !Array.isArray(data)) throw error;
      const count = data.filter(
        (r: { status: string | null }) => r.status !== null,
      ).length;
      if (
        !window.confirm(
          slot.genre_name +
            " " +
            (slot.practice_date ?? "日付未定") +
            " " +
            timeText(slot) +
            " " +
            slot.place +
            "\nこの1回と出欠記録を削除します（現在のメンバーの回答済み " +
            count +
            "件）。続けますか？",
        )
      )
        return;
      const result = await db.rpc("wis_remove_practice_v2", {
        practice_arg: slot.id,
        expected_count: count,
      });
      if (result.error) throw result.error;
      onDone("この1回のコマを削除しました。");
    } catch {
      setNotice("削除を確認できませんでした。一覧を更新して確認してください。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="rounded-xl border p-4">
      <fieldset disabled={busy} className="grid gap-3">
        <legend className="font-bold">
          {slot ? "このコマを編集" : "練習コマを追加"}
        </legend>
        {!slot && (
          <label>
            <input
              type="checkbox"
              checked={weekly}
              onChange={(e) => setWeekly(e.target.checked)}
            />{" "}
            毎週同じ曜日に登録
          </label>
        )}
        <label>
          {weekly ? "期間の開始日" : "練習日"}
          <input
            className={field}
            type="date"
            name="date"
            defaultValue={slot?.practice_date ?? ""}
            required
          />
        </label>
        {weekly && (
          <>
            <label>
              期間の終了日（含む）
              <input className={field} type="date" name="until" required />
            </label>
            <label>
              曜日
              <select className={field} name="weekday" defaultValue="5">
                {["日", "月", "火", "水", "木", "金", "土"].map((d, i) => (
                  <option value={i} key={d}>
                    {d}曜日
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label>
          区分
          <select
            name="kind"
            className={field}
            defaultValue={slot?.slot_kind ?? "normal"}
          >
            {(Object.keys(kindText) as Kind[]).map((k) => (
              <option key={k} value={k}>
                {kindText[k]}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label>
            開始
            <input
              className={field}
              type="time"
              name="start"
              defaultValue={slot?.start_time.slice(0, 5) ?? "18:10"}
              required
            />
          </label>
          <label>
            終了
            <input
              className={field}
              type="time"
              name="end"
              defaultValue={slot?.end_time.slice(0, 5) ?? "18:55"}
              required
            />
          </label>
        </div>
        <label>
          場所
          <input
            className={field}
            name="place"
            defaultValue={slot?.place ?? ""}
            required
          />
        </label>
        <button className="rounded-lg bg-blue-600 p-2 text-white">
          {slot
            ? "変更を保存"
            : weekly
              ? "指定した曜日のコマを登録"
              : "コマを登録"}
        </button>
        {slot && (
          <button className={button} type="button" onClick={remove}>
            この1回を削除
          </button>
        )}
        <p role="status">{notice}</p>
      </fieldset>
    </form>
  );
}
