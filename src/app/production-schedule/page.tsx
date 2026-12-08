"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AppNav from "../AppNav";
import { field } from "../practices/schedule";
import { todayInJapan } from "../practices/dayTimes";
import TodaySchedule, { type DaySlot } from "../practices/TodaySchedule";
import EditDayEntry from "./EditDayEntry";
import DayEditor from "./DayEditor";
import DeleteDaySchedule from "./DeleteDaySchedule";
import { useProductionGenres } from "./useProductionGenres";

export default function ProductionSchedulePage() {
  const { state, genres } = useProductionGenres();
  const [date, setDate] = useState("");
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<DaySlot | null>(null);
  const [editNotice, setEditNotice] = useState("");
  useEffect(() => {
    setDate(todayInJapan());
  }, []);

  return (
    <main className="wis-shell space-y-4">
      <header className="wis-hero wis-practice-hero">
        <p className="wis-brand">W+I&amp;S</p>
        <h1>制作・時間割登録</h1>
      </header>
      <AppNav productionAccess={genres.length > 0} />
      {state === "loading" && <p role="status">制作権限を確認中…</p>}
      {state === "signed-out" && (
        <p>
          <Link className="underline" href="/login">
            ログイン
          </Link>
          してください。
        </p>
      )}
      {state === "error" && (
        <p role="status">制作権限を確認できませんでした。再読み込みしてね。</p>
      )}
      {state === "loaded" && !genres.length && (
        <p>このページは制作スタッフ用です。</p>
      )}
      {genres.length > 0 && date && (
        <>
          <label className="block rounded-xl border bg-white p-3">
            日付
            <input
              className={field}
              type="date"
              value={date}
              onChange={(event) => {
                if (event.target.value) {
                  setDate(event.target.value);
                  setEditNotice("");
                }
              }}
            />
          </label>
          <p role="status">{editNotice}</p>
          <TodaySchedule
            key={date}
            date={date}
            revision={revision}
            onEdit={setEditing}
            editableShows={new Set(genres.map((g) => g.show_name))}
          />
          {editing && (
            <EditDayEntry
              key={editing.id}
              slot={editing}
              date={date}
              genres={genres}
              onClose={() => setEditing(null)}
              onSaved={(nextDate) => {
                setEditing(null);
                setDate(nextDate);
                setRevision((n) => n + 1);
                setEditNotice("時間割を更新しました。");
              }}
            />
          )}
          <DeleteDaySchedule
            key={date}
            date={date}
            shows={[...new Set(genres.map((g) => g.show_name))]}
            onDeleted={() => setRevision((n) => n + 1)}
          />
          <DayEditor
            genres={genres}
            date={date}
            onSaved={() => setRevision((n) => n + 1)}
          />
        </>
      )}
    </main>
  );
}
