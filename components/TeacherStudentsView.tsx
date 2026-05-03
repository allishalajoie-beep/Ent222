"use client";

import { useCallback, useEffect, useState } from "react";
import { getAuthContext } from "@/lib/auth";
import { getSupabaseClient } from "@/lib/supabaseClient";

type Profile = { id: string; full_name: string | null; identity_code: string };
type MoodRow = {
  id: string;
  student_id: string;
  mood: string;
  created_at: string;
};

export default function TeacherStudentsView() {
  const [students, setStudents] = useState<Profile[]>([]);
  const [moodsByStudent, setMoodsByStudent] = useState<Record<string, MoodRow[]>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseClient();
      const ctx = await getAuthContext(supabase);
      if (!ctx || ctx.profile.role !== "teacher") {
        setError("Teacher only.");
        return;
      }
      if (ctx.studentIds.length === 0) {
        setStudents([]);
        setMoodsByStudent({});
        return;
      }

      const { data: profs, error: pErr } = await supabase
        .from("profiles")
        .select("id, full_name, identity_code")
        .in("id", ctx.studentIds);

      if (pErr) throw pErr;
      setStudents((profs ?? []) as Profile[]);

      const { data: moods, error: mErr } = await supabase
        .from("mood_checkins")
        .select("id, student_id, mood, created_at")
        .in("student_id", ctx.studentIds)
        .order("created_at", { ascending: false });

      if (mErr) throw mErr;

      const grouped: Record<string, MoodRow[]> = {};
      for (const m of (moods ?? []) as MoodRow[]) {
        if (!grouped[m.student_id]) grouped[m.student_id] = [];
        if (grouped[m.student_id].length < 10) {
          grouped[m.student_id].push(m);
        }
      }
      setMoodsByStudent(grouped);
    } catch {
      setError("Could not load students.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <p className="text-xl text-[#6d655c]">Loading…</p>;
  }

  return (
    <div>
      <h1 className="text-5xl font-semibold">Students</h1>
      <p className="mt-2 text-lg text-[#6d655c]">
        Students linked to you via Connections, and their recent mood check-ins.
      </p>

      {error ? (
        <p className="mt-6 text-red-600">{error}</p>
      ) : students.length === 0 ? (
        <section className="mt-10 rounded-3xl border border-[#c9beb1] bg-white p-8">
          <p className="text-[#6d655c]">
            No students linked yet. Use Connections to add students by identity
            code.
          </p>
        </section>
      ) : (
        <div className="mt-10 space-y-8">
          {students.map((s) => (
            <section
              key={s.id}
              className="rounded-3xl border border-[#c9beb1] bg-white p-6"
            >
              <h2 className="text-2xl font-semibold">
                {s.full_name || "Student"}
              </h2>
              <p className="mt-1 font-mono text-sm text-[#6d655c]">
                Code: {s.identity_code}
              </p>

              <h3 className="mt-6 text-lg font-medium text-[#3f362e]">
                Mood Check-in (recent)
              </h3>
              <ul className="mt-3 space-y-2">
                {(moodsByStudent[s.id] ?? []).length ? (
                  moodsByStudent[s.id].map((m) => (
                    <li
                      key={m.id}
                      className="rounded-2xl bg-[#faf7f2] px-4 py-3 text-[#1e1b18]"
                    >
                      <span className="font-medium">{m.mood}</span>
                      <span className="ml-3 text-sm text-[#6d655c]">
                        {new Date(m.created_at).toLocaleString()}
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="text-[#6d655c]">No check-ins yet.</li>
                )}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
