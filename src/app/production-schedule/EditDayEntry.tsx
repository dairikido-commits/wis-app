"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";
import { button, field } from "../practices/schedule";
import type { DaySlot } from "../practices/TodaySchedule";
import { ClockInput, PlaceSelect, placeText, readPlace } from "./DayFields";
import type { ProductionGenre } from "./useProductionGenres";
import { resolveDayTimes } from "../practices/dayTimes";

function timeMinutes(clock: string) {
  const [hour, minute] = clock.split(":").map(Number);
  return hour * 60 + minute;
}

export default function EditDayEntry({
  slot,
  date,
  genres,
  onClose,
  onSaved,
}: {
  slot: DaySlot;
  date: string;
  genres: ProductionGenre[];
  onClose: () => void;
  onSaved: (date: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const [newDate, setDate] = useState(date);
  const [start, setStart] = useState(slot.start_time.slice(0, 5));
  const [end, setEnd] = useState(slot.end_time.slice(0, 5));
  const [place, setPlace] = useState(() => readPlace(slot.place ?? ""));
  const [genre, setGenre] = useState(slot.genre_id ?? "");
  const [kind, setKind] = useState(slot.slot_kind);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const event = slot.slot_kind === "event";
  const milestone = slot.event_label === "完パケ";
  const finale = slot.event_label === "Finale";
  const duration = timeMinutes(slot.end_time) - timeMinutes(slot.start_time);
  const resolvedEnd = milestone
    ? start
    : finale
      ? resolveDayTimes(
          [{ start, end: "", duration, milestone: false }],
          start,
        )[0].end
      : end;

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving.current) return;
    if (!resolvedEnd || (!milestone && resolvedEnd <= start)) {
      setNotice("終了は開始より後の時刻にしてください。");
      return;
    }
    saving.current = true;
    setBusy(true);
    setNotice("");
    try {
      const { error } = await createClient().rpc("wis_edit_day_entry", {
        entry_arg: slot.id,
        event_arg: event,
        date_arg: newDate,
        start_arg: start,
        end_arg: resolvedEnd,
        place_arg: milestone ? "" : placeText(place),
        genre_arg: event ? null : genre,
        kind_arg: event ? null : kind,
      });
      if (error) {
        setNotice(
          error.code === "P0001"
            ? error.message
            : "変更を保存できませんでした。再度お試しください。",
        );
        return;
      }
      onSaved(newDate);
    } catch {
      setNotice("変更を保存できませんでした。再度お試しください。");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-label={`${slot.genre_name}を編集`}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving.current) onClose();
      }}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(94vw,32rem)] overflow-y-auto rounded-xl border bg-white p-4 text-black backdrop:bg-black/45"
    >
      <h2 className="mb-2 text-lg font-bold">{slot.genre_name}を編集</h2>
      <form onSubmit={save}>
        <fieldset disabled={busy} className="grid gap-2">
          <label>
            日付
            <input
              type="date"
              className={field}
              required
              value={newDate}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          {!event && (
            <div className="grid grid-cols-2 gap-2">
              <label>
                ジャンル
                <select
                  className={field}
                  required
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                >
                  <option value="">ジャンルを選択</option>
                  {genres
                    .filter((g) => g.show_name === slot.show_name)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.genre_name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                区分
                <select
                  className={field}
                  value={kind}
                  onChange={(e) =>
                    setKind(e.target.value as DaySlot["slot_kind"])
                  }
                >
                  <option value="normal">通常</option>
                  <option value="front">表コマ</option>
                  <option value="back">裏コマ</option>
                </select>
              </label>
            </div>
          )}
          <div className={`grid gap-2 ${milestone ? "" : "grid-cols-2"}`}>
            <label>
              {milestone ? "完全撤収の時刻" : "開始"}
              <ClockInput required value={start} onChange={setStart} />
            </label>
            {!milestone && (
              <label>
                終了
                {finale ? (
                  <input className={field} value={resolvedEnd} readOnly />
                ) : (
                  <ClockInput required value={end} onChange={setEnd} />
                )}
              </label>
            )}
          </div>
          {!milestone && (
            <PlaceSelect
              label="場所"
              required={!event}
              value={place}
              onChange={setPlace}
            />
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-white"
            >
              {busy ? "保存中…" : "変更を保存"}
            </button>
            <button type="button" className={button} onClick={onClose}>
              キャンセル
            </button>
          </div>
          <p role="status">{notice}</p>
        </fieldset>
      </form>
    </dialog>
  );
}
