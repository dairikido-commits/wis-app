"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createClient } from "../../lib/supabase/client";
import AttendanceForm from "./AttendanceForm";
import AttendanceList from "./AttendanceList";
import PracticeEditor from "./PracticeEditor";
import {
  button,
  kindText,
  overlaps,
  timeText,
  type Genre,
  type Slot,
} from "./schedule";

function dateKey(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
function Card({
  slot: p,
  onOpen,
  priority,
}: {
  slot: Slot;
  onOpen: () => void;
  priority: string;
}) {
  return (
    <button
      type="button"
      className="wis-slot"
      data-status={p.status === null ? "unanswered" : p.status === "出席" ? "present" : "other"}
      onClick={onOpen}
    >
      <span className="wis-slot-heading">
        <span className="wis-kind" data-kind={p.slot_kind}>{kindText[p.slot_kind]}</span>
        <strong>{p.genre_name}</strong>
      </span>
      <span className="wis-slot-time">{timeText(p)}<span className="wis-slot-place">{p.place || "場所未定"}</span></span>
      <span className="wis-status">{p.status ?? "未回答"}</span>
      {p.auto_fronts && <span className="wis-slot-note">表コマかぶりのため自動欠席</span>}
      {priority && <span className="wis-slot-note">優先する表コマ：{priority}</span>}
    </button>
  );
}
function Detail({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={onClose}
      aria-label="練習コマの詳細"
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(94vw,32rem)] overflow-y-auto rounded-xl border bg-white p-5 text-black backdrop:bg-black/45"
    >
      <button className={button + " float-right"} onClick={onClose}>
        閉じる
      </button>
      {children}
    </dialog>
  );
}

export default function PracticeCalendar({
  genre,
  genres,
}: {
  genre: Genre;
  genres: Genre[];
}) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [month, setMonth] = useState<Date | null>(null);
  const [filters, setFilters] = useState<string[] | null>(null);
  const [openId, setOpenId] = useState("");
  const [editing, setEditing] = useState(false);
  const [ready, setReady] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const show = genre.show_name;
  useEffect(() => {
    setMonth(new Date());
  }, []);
  useEffect(() => {
    let cancelled = false,
      busy = false;
    const db = createClient();
    async function refresh() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const result = await db.rpc("wis_show_schedule_v2", { show_arg: show });
        if (result.error || !Array.isArray(result.data)) throw result.error;
        if (!cancelled) {
          setSlots(result.data);
          setReady(true);
          setError("");
        }
      } catch {
        if (!cancelled)
          setError(
            "日程を読み込めませんでした。通信またはデータベースの更新状況を確認してください。",
          );
      } finally {
        busy = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [show, version]);
  const reload = () => setVersion((v) => v + 1);
  const choose = (p: Slot) => {
    setEditing(false);
    setOpenId(p.id);
    setNotice("");
  };
  const saved = (message: string) => {
    setOpenId("");
    setEditing(false);
    setNotice(message);
    reload();
  };
  const selected = slots.find((p) => p.id === openId);
  const visible = slots.filter((p) => !filters || filters.includes(p.genre_id));
  const groups = genres.filter((g) => g.show_name === show);
  const otherFronts = (p: Slot) =>
    p.slot_kind === "back"
      ? slots
          .filter((f) => f.slot_kind === "front" && overlaps(f, p))
          .map((f) => f.genre_name)
          .join("・")
      : "";
  if (!month) return <p>カレンダーを読み込み中…</p>;
  const year = month.getFullYear(),
    mi = month.getMonth();
  const dates = Array.from(
    { length: new Date(year, mi + 1, 0).getDate() },
    (_, i) => dateKey(new Date(year, mi, i + 1)),
  );
  const rank = { front: 0, normal: 1, back: 2 };
  const cards = (items: Slot[]) =>
    items.map((p) => (
      <Card
        key={p.id}
        slot={p}
        onOpen={() => choose(p)}
        priority={otherFronts(p)}
      />
    ));
  return (
    <section className="wis-calendar space-y-4">
      <header className="wis-calendar-title"><p>{show}</p><h2>練習カレンダー</h2></header>
      <fieldset className="wis-filters flex flex-wrap gap-2">
        <legend>表示するジャンル</legend>
        <button
          className={button}
          type="button"
          onClick={() => setFilters(null)}
        >
          すべて
        </button>
        {groups.map((g) => (
          <label key={g.id}>
            <input
              type="checkbox"
              checked={!filters || filters.includes(g.id)}
              onChange={() =>
                setFilters((prev) => {
                  const ids = prev ?? groups.map((x) => x.id);
                  return ids.includes(g.id)
                    ? ids.filter((x) => x !== g.id)
                    : [...ids, g.id];
                })
              }
            />{" "}
            {g.genre_name}
          </label>
        ))}
      </fieldset>
      <div className="wis-month">
        <button
          className={button}
          onClick={() => setMonth(new Date(year, mi - 1, 1))}
        >
          前月
        </button>
        <strong>
          {year}年{mi + 1}月
        </strong>
        <button className={button} onClick={() => setMonth(new Date())}>
          今月
        </button>
        <button
          className={button}
          onClick={() => setMonth(new Date(year, mi + 1, 1))}
        >
          翌月
        </button>
      </div>
      <p role="status">{error || notice || (!ready ? "読み込み中…" : "")}</p>
      {ready && (
        <>
          <div className="wis-days grid grid-cols-7 gap-1 text-center text-sm">
            {["日", "月", "火", "水", "木", "金", "土"].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {Array.from({ length: new Date(year, mi, 1).getDay() }, (_, i) => (
              <span key={"pad" + i} />
            ))}
            {dates.map((d, i) => {
              const n = visible.filter((p) => p.practice_date === d).length;
              return (
                <button
                  key={d}
                  disabled={!n}
                  className="wis-day"
                  aria-current={d === dateKey(new Date()) ? "date" : undefined}
                  onClick={() =>
                    document
                      .getElementById("day-" + d)
                      ?.scrollIntoView({ block: "start" })
                  }
                >
                  {i + 1}
                  {n > 0 && <small className="block">{n}件</small>}
                </button>
              );
            })}
          </div>
          {dates.map((d) => {
            const items = visible
              .filter((p) => p.practice_date === d)
              .sort(
                (a, b) =>
                  a.start_time.localeCompare(b.start_time) ||
                  rank[a.slot_kind] - rank[b.slot_kind],
              );
            return (
              items.length > 0 && (
                <div id={"day-" + d} key={d} className="grid gap-2">
                  <h3 className="wis-date-title">{new Intl.DateTimeFormat("ja-JP", {month: "long", day: "numeric", weekday: "short"}).format(new Date(d + "T12:00:00"))}</h3>
                  {cards(items)}
                </div>
              )
            );
          })}
          {!visible.some(
            (p) => p.practice_date && dates.includes(p.practice_date),
          ) && <p>この月に表示するコマはありません。</p>}
          {visible.some((p) => !p.practice_date) && (
            <div className="grid gap-2">
              <h3>日付未定</h3>
              {cards(visible.filter((p) => !p.practice_date))}
            </div>
          )}
          <details className="rounded-xl border p-3">
            <summary>{genre.genre_name}の登録済みのコマ（全期間）</summary>
            <div className="mt-3 grid gap-2">
              {slots
                .filter((p) => p.genre_id === genre.id)
                .map((p) => (
                  <div key={p.id}>
                    <span>{p.practice_date ?? "日付未定"}</span>
                    <Card
                      slot={p}
                      onOpen={() => choose(p)}
                      priority={otherFronts(p)}
                    />
                  </div>
                ))}
            </div>
          </details>
          {genre.role === "creator" && (
            <PracticeEditor key={genre.id} genreId={genre.id} onDone={saved} />
          )}
        </>
      )}
      {selected && (
        <Detail onClose={() => setOpenId("")}>
          <h3 className="font-bold">
            {selected.genre_name}｜{kindText[selected.slot_kind]}
          </h3>
          <p className="mb-4">
            {selected.practice_date ?? "日付未定"}　{timeText(selected)}
            <br />
            {selected.place}
          </p>
          <AttendanceForm
            key={JSON.stringify([
              selected.id,
              selected.status,
              selected.reason,
              selected.auto_fronts,
            ])}
            slot={selected}
            backs={
              selected.slot_kind === "front"
                ? slots.filter(
                    (b) => b.slot_kind === "back" && overlaps(selected, b),
                  )
                : []
            }
            onSaved={reload}
          />
          {selected.role === "creator" && (
            <div className="mt-4 grid gap-3">
              <AttendanceList practiceId={selected.id} revision={version} />
              <button className={button} onClick={() => setEditing(!editing)}>
                {editing ? "編集を閉じる" : "このコマを編集・削除"}
              </button>
              {editing && (
                <PracticeEditor
                  genreId={selected.genre_id}
                  slot={selected}
                  onDone={saved}
                />
              )}
            </div>
          )}
        </Detail>
      )}
    </section>
  );
}
