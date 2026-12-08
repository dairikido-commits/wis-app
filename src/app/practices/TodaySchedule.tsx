"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";
import { todayInJapan } from "./dayTimes";

export type DaySlot = {
  id: string;
  show_name: string;
  genre_name: string;
  genre_id: string | null;
  start_time: string;
  end_time: string;
  place: string;
  slot_kind: "normal" | "front" | "back" | "event";
  event_label: string | null;
};

function groupScheduleRows(slots: DaySlot[]) {
  const rows = new Map<string, DaySlot[]>();
  for (const slot of slots) {
    const key =
      slot.slot_kind === "event"
        ? `event:${slot.id}`
        : `${slot.start_time}-${slot.end_time}`;
    const row = rows.get(key);
    if (row) row.push(slot);
    else rows.set(key, [slot]);
  }
  return [...rows.entries()];
}

function SlotNames({
  slots,
  onEdit,
  editableShows,
}: {
  slots: DaySlot[];
  onEdit?: (slot: DaySlot) => void;
  editableShows?: ReadonlySet<string>;
}) {
  return slots.length ? (
    <ul className="grid gap-2">
      {slots.map((slot) => (
        <li key={slot.id}>
          <strong>
            {slot.event_label === "完パケ" ? "完パケ！" : slot.genre_name}
          </strong>
          {(slot.place || !slot.event_label) && (
            <span className="block text-xs">{slot.place || "場所未定"}</span>
          )}
          {onEdit && editableShows?.has(slot.show_name) && (
            <button
              type="button"
              className="mt-1 rounded border px-2 py-1 text-xs"
              aria-label={`${slot.genre_name}を編集`}
              onClick={() => onEdit(slot)}
            >
              編集
            </button>
          )}
        </li>
      ))}
    </ul>
  ) : (
    <span aria-label="コマなし">—</span>
  );
}

export default function TodaySchedule({
  date,
  revision: refreshVersion = 0,
  onEdit,
  editableShows,
}: {
  date?: string;
  revision?: number;
  onEdit?: (slot: DaySlot) => void;
  editableShows?: ReadonlySet<string>;
}) {
  const [today, setToday] = useState("");
  const [slots, setSlots] = useState<DaySlot[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const db = createClient();
    let active = true;
    let previousDay = "";
    let revision = 0;

    async function refresh() {
      if (!active || document.hidden) return;
      const day = date || todayInJapan();
      if (day !== previousDay) {
        previousDay = day;
        setSlots([]);
        setToday(day);
        setState("loading");
      }

      const request = ++revision;
      const { data: session } = await db.auth.getSession();
      if (!session.session) {
        if (active && request === revision) {
          setSlots([]);
          setState("ready");
        }
        return;
      }
      const { data, error } = await db.rpc("wis_day_schedule", {
        date_arg: day,
      });
      if (!active || request !== revision) return;
      if (!error && Array.isArray(data)) {
        setSlots(data);
        setState("ready");
      } else {
        setState("error");
      }
    }

    void refresh();
    const { data: auth } = db.auth.onAuthStateChange(() => {
      window.setTimeout(() => void refresh(), 0);
    });
    const interval = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      active = false;
      auth.subscription.unsubscribe();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [date, refreshVersion]);

  if (!slots.length) {
    if (!date) return null;
    return (
      <p role="status">
        {state === "loading"
          ? "時間割を読み込み中…"
          : state === "error"
            ? "時間割を読み込めませんでした。"
            : "この日の時間割はありません。"}
      </p>
    );
  }
  const shows = [...new Set(slots.map((slot) => slot.show_name))];

  return (
    <section className="space-y-4 rounded-xl border p-4">
      <h2 className="text-xl font-bold">
        {date ? "1日の時間割" : "今日の時間割"}
      </h2>
      <p className="text-sm">{today.replaceAll("-", "/")}</p>
      {shows.map((show) => {
        const showSlots = slots.filter((slot) => slot.show_name === show);
        const split = showSlots.some(
          (slot) => slot.slot_kind === "front" || slot.slot_kind === "back",
        );
        let regularRow = 0;
        return (
          <div key={show}>
            <h3 className="mb-2 font-bold">{show}</h3>
            <table className="w-full table-fixed border-collapse text-left text-sm">
              <thead className="bg-slate-100">
                <tr>
                  <th scope="col" className="p-2">
                    時刻
                  </th>
                  {split ? (
                    <>
                      <th scope="col" className="p-2">
                        表コマ
                      </th>
                      <th scope="col" className="p-2">
                        裏コマ
                      </th>
                    </>
                  ) : (
                    <th scope="col" className="p-2">
                      ジャンル・場所
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {groupScheduleRows(showSlots).map(([key, row]) => {
                  const slot = row[0];
                  const start = slot.start_time.slice(0, 5);
                  const end = slot.end_time.slice(0, 5);
                  const rowBackground =
                    row.some((slot) => slot.slot_kind !== "event") &&
                    regularRow++ % 2 === 0
                      ? "bg-sky-100"
                      : "bg-white";
                  const separate =
                    split &&
                    row.some(
                      (slot) =>
                        slot.slot_kind === "front" || slot.slot_kind === "back",
                    );
                  return (
                    <tr
                      key={key}
                      className={
                        row.some(
                          (slot) =>
                            slot.event_label === "全集ストレッチ" ||
                            slot.event_label === "Finale",
                        )
                          ? "bg-red-200"
                          : rowBackground
                      }
                    >
                      <th scope="row" className="p-2 align-top tabular-nums">
                        <span className="whitespace-nowrap">{start}</span>
                        {slot.event_label !== "完パケ" && (
                          <span className="inline-block whitespace-nowrap">
                            〜{end}
                          </span>
                        )}
                      </th>
                      {separate ? (
                        <>
                          <td className="break-words p-2 align-top">
                            <SlotNames
                              onEdit={onEdit}
                              editableShows={editableShows}
                              slots={row.filter(
                                (slot) => slot.slot_kind !== "back",
                              )}
                            />
                          </td>
                          <td className="break-words p-2 align-top">
                            <SlotNames
                              onEdit={onEdit}
                              editableShows={editableShows}
                              slots={row.filter(
                                (slot) => slot.slot_kind === "back",
                              )}
                            />
                          </td>
                        </>
                      ) : (
                        <td
                          colSpan={split ? 2 : 1}
                          className="break-words p-2 align-top"
                        >
                          <SlotNames
                            slots={row}
                            onEdit={onEdit}
                            editableShows={editableShows}
                          />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
    </section>
  );
}
