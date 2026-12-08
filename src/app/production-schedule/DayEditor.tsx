"use client";

import { useRef, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";
import { button, field } from "../practices/schedule";
import { resolveDayTimes } from "../practices/dayTimes";
import { ClockInput, emptyPlace, PlaceSelect, placeText } from "./DayFields";

const kinds = [
  "ジャンル",
  "全集ストレッチ",
  "バミリ",
  "Finale",
  "完パケ",
] as const;
type Kind = (typeof kinds)[number];
import type { ProductionGenre } from "./useProductionGenres";
type Row = {
  id: number;
  kind: Kind;
  start: string;
  end: string;
  front: string;
  back: string;
};

const makeRow = (id: number): Row => ({
  id,
  kind: "ジャンル",
  start: "",
  end: "",
  front: "",
  back: "",
});

function DurationPreset({
  label,
  presets,
  choice,
  custom,
  used,
  onChoice,
  onCustom,
}: {
  label: string;
  presets: number[];
  choice: string;
  custom: string;
  used: boolean;
  onChoice: (value: string) => void;
  onCustom: (value: string) => void;
}) {
  return (
    <div className="grid gap-2">
      <label>
        {label}
        <select
          className={field}
          value={choice}
          onChange={(event) => onChoice(event.target.value)}
        >
          {presets.map((value) => (
            <option key={value} value={value}>
              {value}分
            </option>
          ))}
          <option value="other">その他</option>
        </select>
      </label>
      {choice === "other" && (
        <label>
          {label}の分数
          <input
            required={used}
            type="number"
            min={1}
            max={720}
            step={1}
            className={field}
            value={custom}
            onChange={(event) => onCustom(event.target.value)}
          />
        </label>
      )}
    </div>
  );
}

export default function DayEditor({
  genres,
  date,
  onSaved,
}: {
  genres: ProductionGenre[];
  date: string;
  onSaved: () => void;
}) {
  const nextId = useRef(2);
  const [rows, setRows] = useState([makeRow(1)]);
  const [show, setShow] = useState(genres[0].show_name);
  const [first, setFirst] = useState("10:00");
  const [durationChoice, setDurationChoice] = useState("50");
  const [otherDuration, setOtherDuration] = useState("");
  const minutes = Number(
    durationChoice === "other" ? otherDuration : durationChoice,
  );
  const [split, setSplit] = useState(true);
  const [frontPlace, setFrontPlace] = useState(emptyPlace);
  const [backPlace, setBackPlace] = useState(emptyPlace);
  const [stretchChoice, setStretchChoice] = useState("30");
  const [stretchCustom, setStretchCustom] = useState("");
  const [setupChoice, setSetupChoice] = useState("30");
  const [setupCustom, setSetupCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const options = genres.filter((genre) => genre.show_name === show);
  const shows = [...new Set(genres.map((genre) => genre.show_name))];
  const durations: Record<Kind, number> = {
    ジャンル: minutes,
    全集ストレッチ: Number(
      stretchChoice === "other" ? stretchCustom : stretchChoice,
    ),
    バミリ: Number(setupChoice === "other" ? setupCustom : setupChoice),
    Finale: minutes,
    完パケ: 0,
  };
  // When setup rows precede the first genre, place them before its start time.
  const early = rows.findIndex((row) => row.kind === "ジャンル");
  const anchor = (rows[early]?.start || first).split(":").map(Number);
  const offset =
    early < 0
      ? 0
      : rows.slice(0, early).reduce((sum, row) => sum + durations[row.kind], 0);
  const start = anchor[0] * 60 + anchor[1] - offset;
  const initial =
    start >= 0
      ? `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`
      : "";
  const times = resolveDayTimes(
    rows.map((row) => ({
      start: row.start || (early > 0 && rows[early].id === row.id ? first : ""),
      end: row.kind === "Finale" ? "" : row.end,
      duration: durations[row.kind],
      milestone: row.kind === "完パケ",
    })),
    initial,
  );
  const change = (id: number, patch: Partial<Row>) =>
    setRows((list) =>
      list.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );

  function addRow(kind: Kind) {
    const row = { ...makeRow(nextId.current++), kind };
    setRows((list) => {
      if (kind === "完パケ") return [...list, row];
      const index =
        kind === "バミリ"
          ? 0
          : kind === "全集ストレッチ"
            ? list.findIndex((item) => item.kind !== "バミリ")
            : list.findIndex((item) => item.kind === "完パケ");
      if (index < 0) return [...list, row];
      return [...list.slice(0, index), row, ...list.slice(index)];
    });
  }

  async function register(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!Number.isInteger(minutes) || minutes < 30 || minutes > 70) {
      setNotice("1コマの長さは30〜70分で指定してください。");
      return;
    }
    if (rows.some((row) => row.kind === "完パケ" && !row.start)) {
      setNotice("完パケの撤収時刻を入力してください。");
      return;
    }
    if (
      rows.some((row) => row.kind === "完パケ") &&
      rows.slice(0, -1).some((row) => row.kind === "完パケ")
    ) {
      setNotice("完パケは最後の行に置いてください。");
      return;
    }
    if (
      times.some(
        (time, index) =>
          !time.start ||
          !time.end ||
          (rows[index].kind !== "完パケ" && time.end <= time.start),
      )
    ) {
      setNotice("各行の時刻と、全集ストレッチなどの分数を確認してください。");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const { data, error } = await createClient().rpc(
        "wis_register_day_schedule",
        {
          show_arg: show,
          date_arg: date,
          rows_arg: rows.map((row, index) => ({
            start_time: times[index].start,
            end_time: times[index].end,
            label: row.kind === "ジャンル" ? null : row.kind,
            front_id: row.kind === "ジャンル" ? row.front || null : null,
            back_id: row.kind === "ジャンル" && split ? row.back || null : null,
            front_place: row.kind === "完パケ" ? "" : placeText(frontPlace),
            back_place: split ? placeText(backPlace) : "",
            split,
          })),
        },
      );
      if (error) throw error;
      setNotice(`時間割を登録しました（追加 ${data}件）。`);
      onSaved();
    } catch {
      setNotice(
        "登録できませんでした。制作権限、時刻、ジャンル、場所を確認してください。",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={register} className="mt-3 rounded-xl border p-3">
      <fieldset disabled={busy} className="grid gap-3">
        <legend className="font-bold">制作の時間割登録</legend>
        <label>
          公演
          <select
            className={field}
            value={show}
            onChange={(event) => {
              setShow(event.target.value);
              setRows((list) =>
                list.map((row) => ({ ...row, front: "", back: "" })),
              );
            }}
          >
            {shows.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label>
            最初のコマの開始
            <ClockInput required value={first} onChange={setFirst} />
          </label>
          <label>
            1コマの長さ
            <select
              className={field}
              value={durationChoice}
              onChange={(e) => setDurationChoice(e.target.value)}
            >
              {["45", "50", "55", "60"].map((value) => (
                <option key={value} value={value}>
                  {value}分
                </option>
              ))}
              <option value="other">その他</option>
            </select>
          </label>
        </div>
        <p className="text-sm">
          時刻は「0930」や「9:30」とまとめて入力できます。
        </p>
        {durationChoice === "other" && (
          <label>
            1コマの分数（30〜70分）
            <input
              type="number"
              required
              min={30}
              max={70}
              step={1}
              className={field}
              value={otherDuration}
              onChange={(e) => setOtherDuration(e.target.value)}
            />
          </label>
        )}
        <label>
          列の設定
          <select
            className={field}
            value={split ? "split" : "single"}
            onChange={(e) => setSplit(e.target.value === "split")}
          >
            <option value="split">表コマ・裏コマ</option>
            <option value="single">1コマ1ジャンル</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <PlaceSelect
            label={split ? "表コマの場所" : "コマの場所"}
            required={rows.some((row) => row.kind === "ジャンル")}
            value={frontPlace}
            onChange={setFrontPlace}
          />
          {split && (
            <PlaceSelect
              label="裏コマの場所"
              required={rows.some(
                (row) => row.kind === "ジャンル" && !!row.back,
              )}
              value={backPlace}
              onChange={setBackPlace}
            />
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <DurationPreset
            label="全集ストレッチ"
            presets={[30]}
            choice={stretchChoice}
            custom={stretchCustom}
            used={rows.some((row) => row.kind === "全集ストレッチ")}
            onChoice={setStretchChoice}
            onCustom={setStretchCustom}
          />
          <DurationPreset
            label="バミリ"
            presets={[15, 30]}
            choice={setupChoice}
            custom={setupCustom}
            used={rows.some((row) => row.kind === "バミリ")}
            onChoice={setSetupChoice}
            onCustom={setSetupCustom}
          />
        </div>
        <div className="grid gap-2">
          {rows.map((row, index) => (
            <fieldset
              key={row.id}
              className={`rounded border p-2 ${row.kind === "全集ストレッチ" || row.kind === "Finale" ? "bg-red-200" : index % 2 ? "bg-white" : "bg-sky-100"}`}
            >
              <legend className="text-sm">{index + 1}行目</legend>
              <label>
                内容
                <select
                  className={field}
                  value={row.kind}
                  onChange={(e) =>
                    change(row.id, { kind: e.target.value as Kind })
                  }
                >
                  {kinds.map((kind) => (
                    <option key={kind}>{kind}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label>
                  {row.kind === "完パケ" ? "完全撤収の時刻（手入力）" : "開始"}
                  <ClockInput
                    required={row.kind === "完パケ"}
                    value={times[index].start}
                    onChange={(start) => change(row.id, { start })}
                  />
                </label>
                {row.kind !== "完パケ" && (
                  <label>
                    終了
                    {row.kind === "Finale" ? (
                      <input
                        type="text"
                        className={field}
                        value={times[index].end}
                        readOnly
                      />
                    ) : (
                      <ClockInput
                        value={times[index].end}
                        onChange={(end) => change(row.id, { end })}
                      />
                    )}
                  </label>
                )}
              </div>
              {row.kind === "ジャンル" && (
                <div className={`grid gap-2 ${split ? "grid-cols-2" : ""}`}>
                  <label>
                    {split ? "表コマ" : "ジャンル"}
                    <select
                      required
                      className={field}
                      value={row.front}
                      onChange={(e) =>
                        change(row.id, {
                          front: e.target.value,
                          back: row.back === e.target.value ? "" : row.back,
                        })
                      }
                    >
                      <option value="">選択</option>
                      {options.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.genre_name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {split && (
                    <label>
                      裏コマ
                      <select
                        className={field}
                        value={row.back}
                        onChange={(e) =>
                          change(row.id, { back: e.target.value })
                        }
                      >
                        <option value="">なし</option>
                        {options
                          .filter((g) => g.id !== row.front)
                          .map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.genre_name}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
              <div className="mt-2 flex flex-wrap gap-1">
                <button
                  className={button}
                  type="button"
                  disabled={index === 0}
                  onClick={() =>
                    setRows((list) =>
                      list.map((item, i) =>
                        i === index - 1
                          ? row
                          : i === index
                            ? list[index - 1]
                            : item,
                      ),
                    )
                  }
                >
                  上へ
                </button>
                {row.kind !== "完パケ" && (row.start || row.end) && (
                  <button
                    type="button"
                    className={button}
                    onClick={() => change(row.id, { start: "", end: "" })}
                  >
                    時刻を自動に戻す
                  </button>
                )}
                <button
                  className={button}
                  type="button"
                  disabled={rows.length === 1}
                  onClick={() =>
                    setRows((list) => list.filter((item) => item.id !== row.id))
                  }
                >
                  行を外す
                </button>
              </div>
            </fieldset>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {kinds.map((kind) => (
            <button
              key={kind}
              type="button"
              className={button}
              disabled={
                rows.length >= 100 ||
                (kind === "完パケ" && rows.some((row) => row.kind === kind))
              }
              onClick={() => addRow(kind)}
            >
              ＋ {kind === "ジャンル" ? "通常コマ" : kind}
            </button>
          ))}
        </div>
        <button type="submit" className="rounded-lg bg-blue-600 p-2 text-white">
          {busy ? "登録中…" : "時間割を登録"}
        </button>
        <p role="status">{notice}</p>
      </fieldset>
    </form>
  );
}
