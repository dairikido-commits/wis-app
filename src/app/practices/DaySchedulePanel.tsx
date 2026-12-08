"use client";

import { useEffect, useState } from "react";
import { field } from "./schedule";
import { todayInJapan } from "./dayTimes";
import TodaySchedule from "./TodaySchedule";

export default function DaySchedulePanel() {
  const [date, setDate] = useState("");
  useEffect(() => {
    setDate(todayInJapan());
  }, []);

  return (
    <details className="rounded-xl border p-4">
      <summary>終日練・1日の時間割</summary>
      {date && (
        <>
          <label className="mt-3 block">
            日付
            <input
              type="date"
              className={field}
              value={date}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value);
              }}
            />
          </label>
          <TodaySchedule key={date} date={date} />
        </>
      )}
    </details>
  );
}
