import Link from "next/link";
import AppNav from "./AppNav";
import AccountBar from "./practices/AccountBar";
import TodaySchedule from "./practices/TodaySchedule";

export default function Home() {
  return (
    <main className="wis-shell space-y-4">
      <header className="wis-hero wis-practice-hero">
        <p className="wis-brand">W+I&amp;S</p>
        <h1>ホーム</h1>
      </header>

      <AppNav />
      <AccountBar />
      <TodaySchedule />

      <Link
        href="/practices"
        className="wis-home-link block space-y-2 rounded-2xl border border-blue-600 p-5 hover:bg-blue-50 hover:text-blue-900"
      >
        <h2 className="text-xl font-bold">練習日程・出欠 →</h2>
        <p className="text-sm">
          公演・ジャンルを選んで、練習日時や場所、
          カレンダー、お知らせを確認できます。
        </p>
        <p className="text-sm">
          各コマの出席・遅刻・早退・欠席も、ここから回答できます。
        </p>
      </Link>

      <section className="space-y-3 rounded-2xl border p-5">
        <h2 className="font-bold">初めて使う方へ</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>創作者に、ログインに使うメールアドレスを伝える。</li>
          <li>ジャンルに追加してもらったら、練習日程を開く。</li>
          <li>自分の名前を登録して、各コマの出欠を回答する。</li>
        </ol>
        <p className="text-sm">
          遅刻・早退・欠席の場合は、理由も入力してください。
        </p>
      </section>
    </main>
  );
}