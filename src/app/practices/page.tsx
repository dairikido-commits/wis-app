"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";
import AttendanceForm from "./AttendanceForm";
import AttendanceList from "./AttendanceList";
import AccountBar from "./AccountBar";
import NameForm from "./NameForm";
import Announcements from "./Announcements";
import PracticeCalendar from "./PracticeCalendar";
import CreateGenreForm from "./CreateGenreForm";
import AddMemberForm from "./AddMemberForm";
import MemberManager from "./MemberManager";
import AppNav from "../AppNav";
type Genre = {
  id: string;
  show_name: string;
  genre_name: string;
  role: "creator" | "member";
};

type Practice = {
  id: string;
  practice_date: string | null;
  start_time: string;
  end_time: string;
  place: string;
};

const columns = "id, practice_date, start_time, end_time, place";
const field = "mt-1 w-full rounded-lg border p-2";

export default function PracticesPage() {
  const [genres, setGenres] = useState<Genre[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    let loadedUserId = "";
    const db = createClient();

    const { data: authListener } = db.auth.onAuthStateChange(
      (_event, session) => {
        if (loadedUserId && session?.user.id !== loadedUserId) {
          window.location.replace("/login");
        }
      }
    );

    async function loadGenres() {
      const { data: auth, error: authError } = await db.auth.getUser();

      if (cancelled) return;

      if (authError || !auth.user) {
        window.location.replace("/login");
        return;
      }

      loadedUserId = auth.user.id;

      const [genreResult, memberResult] = await Promise.all([
        db
          .from("wis_genres")
          .select("id, show_name, genre_name")
          .order("show_name")
          .order("genre_name"),

        db
          .from("wis_genre_members")
          .select("genre_id, role")
          .eq("user_id", auth.user.id),
      ]);

      if (genreResult.error) throw genreResult.error;
      if (memberResult.error) throw memberResult.error;
      if (cancelled) return;

      const list: Genre[] = [];

      for (const row of genreResult.data ?? []) {
        const membership = memberResult.data?.find(
          (member) => member.genre_id === row.id
        );

        if (
          membership?.role === "creator" ||
          membership?.role === "member"
        ) {
          list.push({
            id: row.id,
            show_name: row.show_name,
            genre_name: row.genre_name,
            role: membership.role,
          });
        }
      }

      setGenres(list);
      setSelectedId(list[0]?.id ?? "");

      if (list.length === 0) {
        setNotice("このアカウントには、所属ジャンルがまだ登録されていません。");
      }
    }

    loadGenres()
      .catch(() => {
        if (!cancelled) {
          setNotice("公演・ジャンルを読み込めませんでした。再読み込みしてね。");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const current = genres.find((genre) => genre.id === selectedId);
  const shows = [...new Set(genres.map((genre) => genre.show_name))];

  return (
    <main className="mx-auto max-w-lg space-y-5 p-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">W+I&S</h1>
        <p className="text-sm">練習日程・出欠</p>
      </header>

      <AppNav />
      <AccountBar />
      {genres.some((genre) => genre.role === "creator") && (
  <CreateGenreForm
    shows={shows}
    onCreated={(created) => {
      setGenres((previous) => [
        ...previous.filter((genre) => genre.id !== created.id),
        { ...created, role: "creator" as const },
      ]);
      setSelectedId(created.id);
      setNotice("");
    }}
  />
)}

      {loading && <p role="status">公演・ジャンルを読み込み中…</p>}
      {notice && <p role="status">{notice}</p>}

      {current && (
        <>
          <section className="space-y-3 rounded-xl border p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                公演
                <select
                  className={field}
                  value={current.show_name}
                  onChange={(event) => {
                    const first = genres.find(
                      (genre) => genre.show_name === event.target.value
                    );
                    if (first) setSelectedId(first.id);
                  }}
                >
                  {shows.map((show) => (
                    <option key={show} value={show}>
                      {show}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                ジャンル
                <select
                  className={field}
                  value={current.id}
                  onChange={(event) => setSelectedId(event.target.value)}
                >
                  {genres
                    .filter(
                      (genre) => genre.show_name === current.show_name
                    )
                    .map((genre) => (
                      <option key={genre.id} value={genre.id}>
                        {genre.genre_name}
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <p>
              このジャンルでの権限：
              {current.role === "creator" ? "創作者" : "コマ生"}
            </p>

            <p className="text-sm">
              切り替えると保存前の入力はリセットされます。
              保存が終わってから切り替えてね。
            </p>
          </section>

          <GenreContent
            key={`genre-${current.id}`}
            genre={current}
          />
        </>
      )}
    </main>
  );
}

function GenreContent({ genre }: { genre: Genre }) {
  const genreId = genre.id;
  const isCreator = genre.role === "creator";

  const [practices, setPractices] = useState<Practice[]>([]);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingPractice, setEditingPractice] =
    useState<Practice | null>(null);

  useEffect(() => {
    if (saving) return;

    let cancelled = false;
    let refreshing = false;
    const db = createClient();
    const loadError =
      "練習日程を取得できませんでした。通信が戻ると再試行します。";

    async function loadPractices(force: boolean) {
      if (cancelled || refreshing || (!force && document.hidden)) {
        return;
      }

      refreshing = true;

      try {
        const { data, error } = await db
          .from("wis_practices")
          .select(columns)
          .eq("genre_id", genreId)
          .order("practice_date", { nullsFirst: false })
          .order("start_time")
          .order("id");

        if (error) throw error;
        if (cancelled) return;

        setPractices(data ?? []);
        setReady(true);
        setNotice((previous) => previous === loadError ? "" : previous);
      } catch {
        if (!cancelled) setNotice(loadError);
      } finally {
        refreshing = false;
      }
    }

    function refreshIfVisible() {
      void loadPractices(false);
    }

    void loadPractices(true);

    const timer = window.setInterval(refreshIfVisible, 15000);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [genreId, saving]);

  async function savePractice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isCreator || !ready || saving) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const date = String(fields.get("date") ?? "");
    const start = String(fields.get("start") ?? "");
    const end = String(fields.get("end") ?? "");
    const place = String(fields.get("place") ?? "").trim();

    if (!date || !start || !end || end <= start || !place) {
      setNotice("日付・場所を入力し、終了時間を開始時間より後にしてね。");
      return;
    }

    setSaving(true);
    setNotice("");

    try {
      const values = {
        practice_date: date,
        start_time: start,
        end_time: end,
        place,
      };

      const table = createClient().from("wis_practices");

      const query = editingPractice
        ? table
            .update(values)
            .eq("id", editingPractice.id)
            .eq("genre_id", genreId)
        : table.insert({ ...values, genre_id: genreId });

      const { data: row, error } = await query.select(columns).single();
      if (error) throw error;

      setPractices((previous) =>
        [...previous.filter((p) => p.id !== row.id), row].sort((a, b) =>
          `${a.practice_date ?? "9999"} ${a.start_time}`.localeCompare(
            `${b.practice_date ?? "9999"} ${b.start_time}`
          )
        )
      );

      form.reset();
      setEditingPractice(null);
      setNotice(
        editingPractice
          ? "コマを変更しました。"
          : "練習コマを登録しました。"
      );
    } catch {
      setNotice(
        "保存を確認できませんでした。再登録する前に、再読み込みして一覧を確認してね。"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p>{genre.show_name}</p>
        <h2 className="text-2xl font-bold">
          {genre.genre_name}の練習日程
        </h2>
      </div>

      <NameForm
        key={`name-${genreId}`}
        genreId={genreId}
      />
    {isCreator && (
  <>
    <AddMemberForm
      key={`add-member-${genreId}`}
      genreId={genreId}
      showName={genre.show_name}
      genreName={genre.genre_name}
    />

    <MemberManager
      key={`members-${genreId}`}
      genreId={genreId}
      showName={genre.show_name}
      genreName={genre.genre_name}
    />
  </>
)}
      <Announcements
        key={`announcements-${genreId}`}
        genreId={genreId}
        isCreator={isCreator}
      />

      <p role="status">{notice}</p>

      {!ready && !notice && <p>練習日程を読み込み中…</p>}

      {ready && (
        <>
          <PracticeCalendar
            key={`calendar-${genreId}`}
            practices={practices}
          />

          <section>
            <h2 className="font-bold">登録済みのコマ</h2>

            {practices.length === 0 && (
              <p>まだ練習コマがありません。</p>
            )}

            <ul className="mt-2 grid gap-2">
              {practices.map((p) => (
                <li key={p.id} className="rounded-lg border p-3">
                  <p>
                    {p.practice_date ?? "日付未定"}　
                    {p.start_time.slice(0, 5)}〜{p.end_time.slice(0, 5)}
                  </p>
                  <p>場所：{p.place || "未定"}</p>

                  <AttendanceForm
                    key={`answer-${p.id}`}
                    practiceId={p.id}
                  />

                  {isCreator && (
                    <AttendanceList
                      key={`list-${p.id}`}
                      practiceId={p.id}
                    />
                  )}

                  {isCreator && (
                    <button
                      type="button"
                      disabled={saving}
                      className="mt-2 rounded-lg border px-3 py-1"
                      onClick={() => {
                        setEditingPractice(p);
                        setNotice("");
                      }}
                    >
                      このコマを編集
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {ready && isCreator && (
        <form
          key={`practice-edit-${editingPractice?.id ?? "new"}`}
          onSubmit={savePractice}
          className="rounded-xl border p-4"
        >
          <fieldset disabled={saving} className="grid gap-3">
            <h2 className="font-bold">
              {editingPractice ? "練習コマを編集" : "練習コマを追加"}
            </h2>

            <label>
              練習日
              <input
                className={field}
                type="date"
                name="date"
                defaultValue={editingPractice?.practice_date ?? ""}
                required
              />
            </label>

            <label>
              開始
              <input
                className={field}
                type="time"
                name="start"
                defaultValue={
                  editingPractice?.start_time.slice(0, 5) ?? "18:00"
                }
                required
              />
            </label>

            <label>
              終了
              <input
                className={field}
                type="time"
                name="end"
                defaultValue={
                  editingPractice?.end_time.slice(0, 5) ?? "20:00"
                }
                required
              />
            </label>

            <label>
              場所
              <input
                className={field}
                name="place"
                defaultValue={editingPractice?.place ?? ""}
                required
              />
            </label>

            <button
              type="submit"
              className="rounded-lg bg-blue-600 p-2 text-white disabled:opacity-50"
            >
              {saving
                ? "保存中…"
                : editingPractice
                  ? "変更を保存"
                  : "このコマを登録"}
            </button>

            {editingPractice && (
              <button
                type="button"
                className="rounded-lg border p-2"
                onClick={() => setEditingPractice(null)}
              >
                編集をやめる
              </button>
            )}
          </fieldset>
        </form>
      )}
    </div>
  );
}