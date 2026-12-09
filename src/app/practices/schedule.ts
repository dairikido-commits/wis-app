export type Kind = "normal" | "front" | "back";
export type Status = "出席" | "遅刻" | "早退" | "欠席";
export type Genre = {
  id: string;
  show_name: string;
  genre_name: string;
  role: "creator" | "member";
  isAssistant?: boolean;
};
export type Slot = {
  id: string;
  genre_id: string;
  genre_name: string;
  role: Genre["role"];
  practice_date: string | null;
  start_time: string;
  end_time: string;
  place: string;
  slot_kind: Kind;
  status: Status | null;
  reason: string | null;
  auto_fronts: string | null;
};
export const kindText = { normal: "通常", front: "表コマ", back: "裏コマ" };
export const field = "mt-1 w-full rounded-lg border p-2";
export const button = "rounded-lg border px-3 py-2 disabled:opacity-50";

export function overlaps(a: Slot, b: Slot) {
  return (
    a.practice_date !== null &&
    a.practice_date === b.practice_date &&
    a.genre_id !== b.genre_id &&
    a.start_time < b.end_time &&
    b.start_time < a.end_time
  );
}
export function timeText(p: Slot) {
  return p.start_time.slice(0, 5) + "〜" + p.end_time.slice(0, 5);
}
