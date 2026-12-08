"use client";

import { useState } from "react";
import { field } from "../practices/schedule";

const places = [
  "フィット",
  "フィット裏",
  "アリーナ",
  "大教室",
  "外部施設",
  "イータ",
  "その他",
];
const etaRooms = [
  "ローズマリー",
  "バジル",
  "ターメリック",
  "パプリカ",
  "ソルト",
];
const placeDetailLabels: Record<string, string> = {
  大教室: "教室番号",
  外部施設: "施設名",
  その他: "場所名",
};

export type Place = { kind: string; detail: string };
export const emptyPlace: Place = { kind: "", detail: "" };

export function placeText({ kind, detail }: Place) {
  const name = detail.trim();
  if (kind === "その他") return name;
  return name ? `${kind}（${name}）` : kind;
}

export function PlaceSelect({
  label,
  value,
  onChange,
  required,
}: {
  label: string;
  value: Place;
  onChange: (value: Place) => void;
  required: boolean;
}) {
  const detailLabel = placeDetailLabels[value.kind];
  return (
    <div className="min-w-0 space-y-2">
      <label className="block">
        {label}
        <select
          className={field}
          value={value.kind}
          required={required}
          onChange={(event) =>
            onChange({ kind: event.target.value, detail: "" })
          }
        >
          <option value="">場所を選択</option>
          {places.map((place) => (
            <option key={place} value={place}>
              {place}
            </option>
          ))}
        </select>
      </label>
      {value.kind === "イータ" && (
        <label className="block">
          {label}のイータの部屋
          <select
            className={field}
            value={value.detail}
            required
            onChange={(event) =>
              onChange({ ...value, detail: event.target.value })
            }
          >
            <option value="">部屋を選択</option>
            {etaRooms.map((room) => (
              <option key={room} value={room}>
                {room}
              </option>
            ))}
          </select>
        </label>
      )}
      {detailLabel && (
        <label className="block">
          {label}の{detailLabel}
          <input
            className={field}
            value={value.detail}
            required
            pattern={String.raw`.*\S.*`}
            onChange={(event) =>
              onChange({ ...value, detail: event.target.value })
            }
          />
        </label>
      )}
    </div>
  );
}

function normalizeClock(value: string) {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(value.normalize("NFKC").trim());
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

export function ClockInput({
  value,
  onChange,
  required,
}: {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      className={field}
      placeholder="例 0930"
      required={required}
      value={draft ?? value}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const raw = event.target.value;
        const normalized = raw.trim() ? normalizeClock(raw) : "";
        setDraft(raw);
        event.currentTarget.setCustomValidity(
          normalized === null
            ? "0930 または 9:30 のように時刻を入力してください。"
            : "",
        );
        if (normalized !== null) onChange(normalized);
      }}
      onBlur={(event) => {
        const raw = event.currentTarget.value;
        if (!raw.trim() || normalizeClock(raw)) setDraft(null);
      }}
    />
  );
}

export function readPlace(value: string): Place {
  const parsed = /^(大教室|外部施設|イータ)（(.+)）$/.exec(value);
  if (parsed && (parsed[1] !== "イータ" || etaRooms.includes(parsed[2]))) {
    return { kind: parsed[1], detail: parsed[2] };
  }
  if (
    places.includes(value) &&
    !placeDetailLabels[value] &&
    value !== "イータ"
  ) {
    return { kind: value, detail: "" };
  }
  return value ? { kind: "その他", detail: value } : emptyPlace;
}
