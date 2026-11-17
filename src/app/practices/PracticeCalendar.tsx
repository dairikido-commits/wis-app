"use client";

import { useEffect, useState } from "react";

type Practice = {
  id: string;
  practice_date: string | null;
  start_time: string;
  end_time: string;
  place: string;
};

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const button = "rounded-lg border px-3 py-2";

function dateText(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function PracticeCalendar({
  practices,
}: {
  practices: Practice[];
}) {
  const [month, setMonth] = useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = useState("");

  function showToday() {
    const today = new Date();
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDate(dateText(today));
  }

  useEffect(() => {
    showToday();
  }, []);

  if (!month) {
    return <p>カレンダーを読み込み中…</p>;
  }

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const selectedPractices = practices
    .filter((p) => p.practice_date === selectedDate)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));

  const undatedCount = practices.filter((p) => !p.practice_date).length;

  function changeMonth(amount: number) {
    setMonth(new Date(year, monthIndex + amount, 1));
    setSelectedDate("");
  }

  return (
    <section className="space-y-4 rounded-xl border p-4">
      <h2 className="text-xl font-bold">このジャンルの練習カレンダー</h2>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className={button}
          onClick={() => changeMonth(-1)}
        >
          前月
        </button>

        <p className="font-bold" aria-live="polite">
          {year}年{monthIndex + 1}月
        </p>

        <button
          type="button"
          className={button}
          onClick={() => changeMonth(1)}
        >
          翌月
        </button>
      </div>

      <button type="button" className={button} onClick={showToday}>
        今日に戻る
      </button>

      <div className="grid grid-cols-7 gap-1">
        {weekdays.map((day) => (
          <div key={day} className="py-1 text-center text-sm">
            {day}
          </div>
        ))}

        {Array.from({ length: firstWeekday }, (_, index) => (
          <div key={`blank-${index}`} aria-hidden="true" />
        ))}

        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = index + 1;
          const date = dateText(new Date(year, monthIndex, day));
          const count = practices.filter(
            (p) => p.practice_date === date
          ).length;
          const selected = selectedDate === date;

          return (
            <button
              key={date}
              type="button"
              aria-label={`${year}年${monthIndex + 1}月${day}日、練習${count}件`}
              aria-pressed={selected}
              onClick={() => setSelectedDate(date)}
              className={`min-h-14 min-w-0 rounded-lg border p-1 text-center ${
                selected ? "bg-blue-600 text-white" : ""
              }`}
            >
              <span className="block">{day}</span>
              <span className="block text-xs font-bold">
                {count > 0 ? `${count}件` : "　"}
              </span>
            </button>
          );
        })}
      </div>

      <div className="space-y-2 border-t pt-3" aria-live="polite">
        {selectedDate ? (
          <>
            <h3 className="font-bold">{selectedDate}の練習</h3>

            {selectedPractices.length === 0 && (
              <p>この日の練習は登録されていません。</p>
            )}

            {selectedPractices.map((p) => (
              <div key={p.id} className="rounded-lg border p-3">
                <p>
                  {p.start_time.slice(0, 5)}〜{p.end_time.slice(0, 5)}
                </p>
                <p className="break-words">場所：{p.place || "未定"}</p>
              </div>
            ))}
          </>
        ) : (
          <p>日付を押すと、その日の練習が表示されます。</p>
        )}
      </div>

      {undatedCount > 0 && (
        <p className="text-sm">
          日付未定のコマが{undatedCount}件あります。
          詳細は登録済みのコマ一覧で確認してね。
        </p>
      )}
    </section>
  );
}