"use client";

import { useEffect, useState } from "react";
import AppNav from "../AppNav";
import { todayInJapan } from "../practices/dayTimes";
import { button, field } from "../practices/schedule";
import TodaySchedule from "../practices/TodaySchedule";

export default function TimetablePage() {
  const [date, setDate] = useState("");
  useEffect(() => setDate(todayInJapan()), []);

  return (
    <main className="wis-shell space-y-4">
      <header className="wis-hero wis-practice-hero">
        <p className="wis-brand">W+I&amp;S</p>
        <h1>時間割を見る</h1>
      </header>
      <AppNav />
      <section className="flex flex-wrap items-end gap-3 rounded-xl border p-3">
        <label>
          表示する日付
          <input
            type="date"
            className={field}
            value={date}
            onChange={(event) => {
              if (event.target.value) setDate(event.target.value);
            }}
          />
        </label>
        <button
          type="button"
          className={button}
          onClick={() => setDate(todayInJapan())}
        >
          今日
        </button>
      </section>
      {date && <TodaySchedule key={date} date={date} />}
    </main>
  );
}
