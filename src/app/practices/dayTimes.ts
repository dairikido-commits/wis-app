const japanDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayInJapan(now = new Date()) {
  const date = japanDate.formatToParts(now);
  const value = (type: string) =>
    date.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export type DraftTime = { start: string; end: string };

function minutes(time: string) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

function clock(total: number) {
  if (!Number.isInteger(total) || total < 0 || total >= 1440) return "";
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function resolveDayTimes(
  rows: (DraftTime & { duration: number; milestone: boolean })[],
  firstStart: string,
) {
  let nextStart = firstStart;
  return rows.map((row) => {
    const start = row.milestone ? row.start : row.start || nextStart;
    const end = row.milestone
      ? start
      : row.end ||
        (row.duration > 0 ? clock(minutes(start) + row.duration) : "");
    nextStart = row.milestone || minutes(end) > minutes(start) ? end : "";
    return { start, end };
  });
}
