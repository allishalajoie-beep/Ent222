"use client";

import { useCallback, useEffect, useState } from "react";
import { getAuthContext } from "@/lib/auth";
import { getSupabaseClient } from "@/lib/supabaseClient";

type Entry = {
  id: string;
  student_id: string;
  title: string;
  content: string;
  created_at: string;
};

export default function TeacherJournalView() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const ctx = await getAuthContext(supabase);
      if (!ctx || ctx.profile.role !== "teacher") return;
      if (ctx.studentIds.length === 0) {
        setEntries([]);
        setLoading(false);
        return;
      }

      const { data: profs } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", ctx.studentIds);

      const nm: Record<string, string> = {};
      for (const p of profs ?? []) {
        nm[p.id as string] = (p.full_name as string) || "Student";
      }
      setNames(nm);

      const { data: ent, error: eErr } = await supabase
        .from("journal_entries")
        .select("id, student_id, title, content, created_at")
        .in("student_id", ctx.studentIds)
        .order("created_at", { ascending: false });

      if (eErr) throw eErr;
      const list = (ent ?? []) as Entry[];
      setEntries(list);

      if (list.length === 0) {
        setLoading(false);
        return;
      }

      const ids = list.map((x) => x.id);
      const { data: fb } = await supabase
        .from("journal_teacher_feedback")
        .select("journal_entry_id, comment, updated_at")
        .in("journal_entry_id", ids);

      const fMap: Record<string, string> = {};
      const d: Record<string, string> = {};
      for (const row of fb ?? []) {
        const jid = row.journal_entry_id as string;
        fMap[jid] = (row.comment as string) ?? "";
        d[jid] = (row.comment as string) ?? "";
      }
      setFeedback(fMap);
      setDrafts(d);
    } catch {
      setStatus("Failed to load journals.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveComment(entryId: string) {
    setStatus("Saving…");
    const supabase = getSupabaseClient();
    const ctx = await getAuthContext(supabase);
    if (!ctx || ctx.profile.role !== "teacher") {
      setStatus("Unauthorized.");
      return;
    }

    const comment = (drafts[entryId] ?? "").trim();
    const { error } = await supabase.from("journal_teacher_feedback").upsert(
      {
        journal_entry_id: entryId,
        teacher_id: ctx.userId,
        comment,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "journal_entry_id" },
    );

    if (error) {
      setStatus(error.message);
      return;
    }

    setFeedback((prev) => ({ ...prev, [entryId]: comment }));
    setStatus("Saved.");
  }

  if (loading) {
    return <p className="text-xl text-[#6d655c]">Loading…</p>;
  }

  return (
    <div>
      <h1 className="text-5xl font-semibold">Student journals</h1>
      <p className="mt-2 text-lg text-[#6d655c]">
        Read entries from linked students and leave feedback.
      </p>

      {status ? (
        <p className="mt-4 text-sm text-[#6d655c]">{status}</p>
      ) : null}

      {entries.length === 0 ? (
        <section className="mt-10 rounded-3xl border border-[#c9beb1] bg-white p-8">
          <p className="text-[#6d655c]">No journal entries from linked students.</p>
        </section>
      ) : (
        <div className="mt-10 space-y-8">
          {entries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-3xl border border-[#c9beb1] bg-white p-6"
            >
              <p className="text-sm font-medium text-[#6d655c]">
                {names[entry.student_id] || "Student"} ·{" "}
                {new Date(entry.created_at).toLocaleString()}
              </p>
              <h2 className="mt-2 text-xl font-semibold">
                {entry.title || "Untitled"}
              </h2>
              <p className="mt-3 whitespace-pre-wrap text-[#5f564e]">
                {entry.content}
              </p>

              <div className="mt-6 border-t border-[#e5ddd2] pt-4">
                <label className="text-sm font-medium text-[#3f362e]">
                  Your feedback
                </label>
                <textarea
                  value={drafts[entry.id] ?? ""}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [entry.id]: e.target.value,
                    }))
                  }
                  placeholder="Write a comment for this student…"
                  className="mt-2 min-h-[100px] w-full rounded-2xl border border-[#c9beb1] p-4 outline-none"
                />
                <button
                  type="button"
                  onClick={() => saveComment(entry.id)}
                  className="mt-3 rounded-2xl bg-[#3f362e] px-5 py-3 text-white"
                >
                  Save feedback
                </button>
                {feedback[entry.id] ? (
                  <p className="mt-2 text-xs text-[#8a7f74]">
                    Last saved comment is shown above; edit and save to update.
                  </p>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
