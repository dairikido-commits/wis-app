"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";
import AccountBar from "./AccountBar";
import NameForm from "./NameForm";
import Announcements from "./Announcements";
import Feedback from "./Feedback";
import PracticeCalendar from "./PracticeCalendar";
import DaySchedulePanel from "./DaySchedulePanel";
import CreateGenreForm from "./CreateGenreForm";
import AddMemberForm from "./AddMemberForm";
import MemberManager from "./MemberManager";
import AppNav from "../AppNav";
import { field, type Genre } from "./schedule";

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
      },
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
          .select("genre_id, role, is_assistant")
          .eq("user_id", auth.user.id),
      ]);

      if (genreResult.error) throw genreResult.error;
      if (memberResult.error) throw memberResult.error;
      if (cancelled) return;

      const list: Genre[] = [];

      for (const row of genreResult.data ?? []) {
        const membership = memberResult.data?.find(
          (member) => member.genre_id === row.id,
        );

        if (membership?.role === "creator" || membership?.role === "member") {
          list.push({
            id: row.id,
            show_name: row.show_name,
            genre_name: row.genre_name,
            role: membership.role,
            isAssistant: membership.is_assistant === true,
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
    <main className="wis-shell space-y-4">
      <header className="wis-hero wis-practice-hero">
        <p className="wis-brand">W+I&amp;S</p>
        <h1>練習日程・出欠</h1>
      </header>

      <AppNav />
      <DaySchedulePanel />
      <details className="wis-account">
        <summary>アカウント・表示名</summary>
        <AccountBar />
        {current && <NameForm />}
      </details>
      {loading && <p role="status">公演・ジャンルを読み込み中…</p>}
      {notice && <p role="status">{notice}</p>}

      {current && (
        <>
          <section className="wis-selection space-y-3 rounded-xl border p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                公演
                <select
                  className={field}
                  value={current.show_name}
                  onChange={(event) => {
                    const first = genres.find(
                      (genre) => genre.show_name === event.target.value,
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
                    .filter((genre) => genre.show_name === current.show_name)
                    .map((genre) => (
                      <option key={genre.id} value={genre.id}>
                        {genre.genre_name}
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <p className="wis-role">
              このジャンルでの権限：
              {current.role === "creator"
                ? current.isAssistant
                  ? "アシスタント"
                  : "創作者"
                : "コマ生"}
            </p>

            <p className="text-sm">
              切り替えると保存前の入力はリセットされます。
              保存が終わってから切り替えてね。
            </p>
          </section>

          <PracticeCalendar
            key={current.show_name}
            genre={current}
            genres={genres}
          />
          {current.role === "creator" && (
            <div key={`members-${current.id}`} className="space-y-4">
              <AddMemberForm
                genreId={current.id}
                showName={current.show_name}
                genreName={current.genre_name}
              />
              <MemberManager
                genreId={current.id}
                showName={current.show_name}
                genreName={current.genre_name}
              />
            </div>
          )}
          <Feedback key={`feedback-${current.id}`} genre={current} />
          <Announcements
            key={`announcements-${current.id}`}
            genreId={current.id}
            isCreator={current.role === "creator"}
          />
        </>
      )}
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
    </main>
  );
}
