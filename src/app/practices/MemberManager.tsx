"use client";

import { useRef, useState } from "react";
import { createClient } from "../../lib/supabase/client";

type Member = {
  user_id: string;
  display_name: string;
  member_role: "creator" | "member";
  email: string | null;
  is_assistant?: boolean;
};

const button = "rounded-lg border px-3 py-2 disabled:opacity-50";

export default function MemberManager({
  genreId,
  showName,
  genreName,
}: {
  genreId: string;
  showName: string;
  genreName: string;
}) {
  const [members, setMembers] = useState<Member[]>([]);
  const [userId, setUserId] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const busyRef = useRef(false);

  async function readMembers(): Promise<Member[]> {
    const { data, error } = await createClient().rpc("wis_genre_member_list", {
      target_genre_id: genreId,
    });

    if (error) throw error;

    const rows: unknown = data;

    function isMember(value: unknown): value is Member {
      if (typeof value !== "object" || value === null) {
        return false;
      }

      return (
        "user_id" in value &&
        typeof value.user_id === "string" &&
        "display_name" in value &&
        typeof value.display_name === "string" &&
        "member_role" in value &&
        (value.member_role === "creator" || value.member_role === "member") &&
        "email" in value &&
        (typeof value.email === "string" || value.email === null)
      );
    }

    if (!Array.isArray(rows) || !rows.every(isMember)) {
      throw new Error("メンバー一覧のデータ形式を確認できませんでした。");
    }

    const { data: assistants, error: assistantError } =
      await createClient().rpc("wis_assistant_members", { g: genreId });
    if (assistantError || !Array.isArray(assistants))
      throw assistantError ?? new Error("表示役割を確認できませんでした。");
    const ids = new Set(assistants);
    return rows.map((member) => ({
      ...member,
      is_assistant: ids.has(member.user_id),
    }));
  }

  async function loadMembers() {
    if (busyRef.current) return;

    busyRef.current = true;
    setBusy(true);
    setNotice("");
    setLoaded(false);
    setMembers([]);

    try {
      const { data: auth, error } = await createClient().auth.getUser();

      if (error || !auth.user) {
        throw new Error("ログインを確認できませんでした。");
      }

      const rows = await readMembers();

      setUserId(auth.user.id);
      setMembers(rows);
      setLoaded(true);
    } catch {
      setNotice(
        "一覧を取得できませんでした。通信と、このジャンルの創作者権限を確認してね。",
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function removeMember(member: Member) {
    if (
      busyRef.current ||
      member.member_role !== "member" ||
      member.user_id === userId
    )
      return;
    if (
      !window.confirm(
        (member.display_name || member.email || member.user_id) +
          " を「" +
          showName +
          "／" +
          genreName +
          "」から外しますか？",
      )
    )
      return;
    busyRef.current = true;
    setBusy(true);
    try {
      const { error } = await createClient().rpc("wis_remove_member_v2", {
        genre_arg: genreId,
        member_arg: member.user_id,
      });
      if (error) throw error;
      setMembers(await readMembers());
      setNotice("このジャンルから外しました。");
    } catch {
      setLoaded(false);
      setMembers([]);
      setNotice("結果を確認できませんでした。一覧を更新してください。");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function changeAssistant(member: Member) {
    if (busyRef.current) return;
    const assistant = !member.is_assistant;
    const label = assistant ? "アシスタント" : "創作者";
    if (
      !window.confirm(
        `${showName}／${genreName}で${member.display_name || "このメンバー"}を${label}に変更しますか？ アシスタントには創作者と同じ権限があります。`,
      )
    )
      return;
    busyRef.current = true;
    setBusy(true);
    setNotice("");
    try {
      const { error } = await createClient().rpc("wis_set_assistant", {
        g: genreId,
        target: member.user_id,
        assistant,
      });
      if (error) throw error;
      setMembers(await readMembers());
      setNotice(`${label}に変更しました。`);
    } catch {
      setNotice("変更を確認できませんでした。メンバー一覧を更新してください。");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function changeRole(member: Member) {
    if (busyRef.current || !userId || member.user_id === userId) return;

    const nextRole = member.member_role === "creator" ? "member" : "creator";
    const roleName = nextRole === "creator" ? "創作者" : "コマ生";

    const explanation =
      nextRole === "creator"
        ? "このジャンルの日程・連絡事項の編集、出欠一覧の閲覧、メンバー管理ができるようになります。また、新しい公演・ジャンルを作成できます。"
        : "このジャンルの編集・管理権限を外します。日程・連絡事項の閲覧と、自分の出欠回答は引き続きできます。";

    const confirmed = window.confirm(
      `${showName}／${genreName}\n\n` +
        `${member.display_name || "名前未登録"}\n` +
        `${member.email || member.user_id}\n\n` +
        `この人を「${roleName}」に変更しますか？\n\n${explanation}`,
    );

    if (!confirmed) return;

    busyRef.current = true;
    setBusy(true);
    setNotice("");

    let saved = false;

    try {
      const db = createClient();
      const { data: auth, error: authError } = await db.auth.getUser();

      if (authError || auth.user?.id !== userId) {
        throw new Error("ログイン状態が変わりました。");
      }

      const { data, error } = await db.rpc("wis_change_member_role", {
        target_genre_id: genreId,
        target_user_id: member.user_id,
        target_role: nextRole,
      });

      if (error) throw error;
      if (typeof data !== "string") {
        throw new Error("変更結果を確認できませんでした。");
      }

      saved = true;

      const rows = await readMembers();
      setMembers(rows);
      setLoaded(true);
      setNotice(
        `このジャンルでの権限を「${roleName}」に変更しました。変更された本人の画面は再読み込みしてね。`,
      );
    } catch {
      setMembers([]);
      setLoaded(false);
      setNotice(
        saved
          ? "権限の変更は保存できました。一覧を取得できなかったので「一覧を表示」を押して確認してね。"
          : "変更を確認できませんでした。「一覧を表示」で現在の権限を確認してね。",
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const viewerIsAssistant = members.some(
    (member) => member.user_id === userId && member.is_assistant,
  );

  return (
    <details className="rounded-xl border p-4">
      <summary className="cursor-pointer font-bold">
        メンバー一覧・権限の変更
      </summary>

      <div className="mt-3 space-y-3">
        <p className="font-bold">
          {showName}／{genreName}
        </p>

        <button
          type="button"
          className={button}
          disabled={busy}
          onClick={loadMembers}
        >
          {busy ? "処理中…" : loaded ? "一覧を更新" : "一覧を表示"}
        </button>

        <p role="status">{notice}</p>

        {loaded && <p>登録人数：{members.length}人</p>}

        <ul className="space-y-2">
          {members.map((member) => {
            const isMe = member.user_id === userId;

            return (
              <li
                key={member.user_id}
                className="space-y-2 rounded-lg border p-3"
              >
                <p className="break-words font-bold">
                  {member.display_name || "名前未登録"}
                  {member.member_role === "creator" &&
                    (member.is_assistant ? "（アシスタント）" : "（創作者）")}
                  {isMe ? "（自分）" : ""}
                </p>

                <p className="break-all text-sm">
                  {member.email || "メールアドレス未登録"}
                </p>

                <p>
                  現在の権限：
                  {member.member_role === "creator"
                    ? member.is_assistant
                      ? "アシスタント"
                      : "創作者"
                    : "コマ生"}
                </p>

                {isMe && !viewerIsAssistant && (
                  <p className="text-sm">自分の表示役割を変更できます。</p>
                )}
                {!isMe && (!viewerIsAssistant || member.is_assistant) && (
                  <button
                    type="button"
                    className={button}
                    disabled={busy}
                    onClick={() => changeRole(member)}
                  >
                    {member.member_role === "creator"
                      ? "コマ生に変更する"
                      : "創作者に変更する"}
                  </button>
                )}
                {(!viewerIsAssistant || member.member_role === "member") && (
                  <button
                    type="button"
                    className={button}
                    disabled={busy}
                    onClick={() => void changeAssistant(member)}
                  >
                    {member.is_assistant
                      ? "創作者の表示に戻す"
                      : "アシスタントに変更する"}
                  </button>
                )}
                {!isMe && member.member_role === "member" && (
                  <button
                    type="button"
                    disabled={busy}
                    className={button}
                    onClick={() => removeMember(member)}
                  >
                    このジャンルから外す
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}
