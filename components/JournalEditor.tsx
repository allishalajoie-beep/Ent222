"use client";

import { useEffect, useState } from "react";
import { isStudentLikeRole } from "@/lib/auth";
import { getSupabaseClient } from "@/lib/supabaseClient";

type JournalEntry = {
  id: string;
  title: string;
  content: string;
  created_at?: string;
};

type FeedbackInfo = {
  comment: string;
  teacherName: string | null;
  updated_at: string | null;
};

type JournalAnalysis = {
  summary: string;
  mood: string;
  riskLevel: "low" | "medium" | "high";
  suggestions: string[];
};

export default function JournalEditor() {
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [now, setNow] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [feedbackByEntry, setFeedbackByEntry] = useState<
    Record<string, FeedbackInfo>
  >({});
  const [analysis, setAnalysis] = useState<JournalAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadEntries() {
      const supabase = getSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) {
        if (!cancelled) {
          setStatus("Sign in to view and save journal entries.");
        }
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (!profile?.role || !isStudentLikeRole(profile.role)) {
        if (!cancelled) {
          setStatus("Journal is available to student accounts.");
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from("journal_entries")
          .select("id, title, content, created_at")
          .eq("student_id", user.id)
          .order("created_at", { ascending: false });

        if (cancelled) return;
        if (error) throw error;
        const list = (data as JournalEntry[]) ?? [];
        setEntries(list);

        if (list.length === 0) {
          setFeedbackByEntry({});
          return;
        }

        const ids = list.map((e) => e.id);
        const { data: fbRows } = await supabase
          .from("journal_teacher_feedback")
          .select("journal_entry_id, comment, updated_at, teacher_id")
          .in("journal_entry_id", ids);

        const teacherIds = [
          ...new Set(
            (fbRows ?? []).map((r) => r.teacher_id as string).filter(Boolean),
          ),
        ];
        let nameById: Record<string, string> = {};
        if (teacherIds.length > 0) {
          const { data: profs } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", teacherIds);
          nameById = Object.fromEntries(
            (profs ?? []).map((p) => [
              p.id as string,
              (p.full_name as string) || "Teacher",
            ]),
          );
        }

        const map: Record<string, FeedbackInfo> = {};
        for (const row of fbRows ?? []) {
          const jid = row.journal_entry_id as string;
          const tid = row.teacher_id as string;
          map[jid] = {
            comment: (row.comment as string) || "",
            teacherName: nameById[tid] ?? null,
            updated_at: (row.updated_at as string) ?? null,
          };
        }
        setFeedbackByEntry(map);
      } catch {
        if (!cancelled) {
          setStatus("Failed to load journal entries.");
        }
      }
    }

    loadEntries();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  async function handleSave() {
    if (!text.trim() || saving) return;

    setSaving(true);
    setStatus("Saving...");

    try {
      const supabase = getSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setStatus("Please sign in to save.");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (!profile?.role || !isStudentLikeRole(profile.role)) {
        setStatus("Only student accounts can save journal entries.");
        return;
      }

      const title = "New entry";
      const { data, error } = await supabase
        .from("journal_entries")
        .insert({ title, content: text.trim(), student_id: user.id })
        .select("id, title, content, created_at")
        .single();

      if (error) throw error;
      if (!data) {
        setStatus("Failed to save entry.");
        return;
      }

      const submittedAt = (data as JournalEntry).created_at;
      setStatus(
        `Entry saved successfully at ${
          submittedAt ? new Date(submittedAt).toLocaleString() : "just now"
        }.`,
      );
      setEntries((prev) => [data as JournalEntry, ...prev]);
      setText("");
    } catch {
      setStatus("Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEntry(entryId: string) {
    if (deletingEntryId) return;
    setDeletingEntryId(entryId);
    setStatus("");

    try {
      const supabase = getSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setStatus("Please sign in to delete entries.");
        return;
      }

      const { error } = await supabase
        .from("journal_entries")
        .delete()
        .eq("id", entryId)
        .eq("student_id", user.id);

      if (error) throw error;

      setEntries((prev) => prev.filter((entry) => entry.id !== entryId));
      setFeedbackByEntry((prev) => {
        const next = { ...prev };
        delete next[entryId];
        return next;
      });
      setStatus("Entry deleted.");
    } catch {
      setStatus("Could not delete this entry.");
    } finally {
      setDeletingEntryId(null);
    }
  }

  async function handleAnalyzeJournal() {
    const content = text.trim();
    if (!content || analyzing) return;

    setAnalyzing(true);
    setAnalysisError("");
    setAnalysis(null);

    try {
      const response = await fetch("/api/journal-analysis", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ content }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "analysis_failed");
      }

      setAnalysis({
        summary:
          typeof data?.summary === "string"
            ? data.summary
            : "No summary generated.",
        mood: typeof data?.mood === "string" ? data.mood : "Unknown",
        riskLevel:
          data?.riskLevel === "high" ||
          data?.riskLevel === "medium" ||
          data?.riskLevel === "low"
            ? data.riskLevel
            : "low",
        suggestions: Array.isArray(data?.suggestions) ? data.suggestions : [],
      });
    } catch {
      setAnalysisError("AI analysis failed. Please try again.");
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="rounded-3xl border border-[#c9beb1] bg-white p-6">
      <h2 className="text-2xl font-semibold">Journal</h2>
      <p className="mt-2 text-sm text-[#8a7f74]">
        Current time: {now.toLocaleString()}
      </p>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Write how your day went..."
        className="mt-4 h-64 w-full rounded-2xl border border-[#c9beb1] p-4 outline-none"
      />

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={!text.trim() || saving}
          className="rounded-2xl bg-[#3f362e] px-5 py-3 text-white disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save entry"}
        </button>
        <button
          type="button"
          onClick={handleAnalyzeJournal}
          disabled={!text.trim() || analyzing}
          className="rounded-2xl border border-[#3f362e] px-5 py-3 text-[#3f362e] disabled:opacity-60"
        >
          {analyzing ? "Analyzing..." : "Analyze mood with AI"}
        </button>
      </div>

      <p className="mt-4 text-base text-[#8a7f74]">{status}</p>
      {analysisError ? <p className="mt-2 text-sm text-red-600">{analysisError}</p> : null}
      {analysis ? (
        <div className="mt-4 rounded-2xl border border-[#d8cec2] bg-[#faf7f2] p-4">
          <p className="text-sm font-medium text-[#3f362e]">
            AI emotional analysis (non-medical)
          </p>
          <p className="mt-2 text-sm text-[#5f564e]">
            <span className="font-medium">Summary: </span>
            {analysis.summary}
          </p>
          <p className="mt-1 text-sm text-[#5f564e]">
            <span className="font-medium">Mood: </span>
            {analysis.mood}
          </p>
          <p className="mt-1 text-sm text-[#5f564e]">
            <span className="font-medium">Risk level: </span>
            {analysis.riskLevel}
          </p>
          {analysis.suggestions.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#5f564e]">
              {analysis.suggestions.map((tip, index) => (
                <li key={`${tip}-${index}`}>{tip}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="mt-8">
        <h3 className="text-xl font-semibold">Previous Entries</h3>

        <div className="mt-4 space-y-3">
          {entries.map((entry) => {
            const fb = feedbackByEntry[entry.id];
            return (
              <div
                key={entry.id}
                className="rounded-2xl border border-[#e2d8cb] bg-[#faf7f2] p-4"
              >
                <p className="font-medium">{entry.title || "Untitled"}</p>
                <p className="mt-2 text-[#5f564e]">{entry.content}</p>
                <p className="mt-2 text-xs text-[#8a7f74]">
                  Submitted at:{" "}
                  {entry.created_at
                    ? new Date(entry.created_at).toLocaleString()
                    : "Unknown"}
                </p>
                <button
                  type="button"
                  onClick={() => handleDeleteEntry(entry.id)}
                  disabled={deletingEntryId === entry.id}
                  className="mt-3 rounded-xl border border-[#c9beb1] px-3 py-1.5 text-sm text-[#3f362e] hover:bg-[#f2ece4] disabled:opacity-60"
                >
                  {deletingEntryId === entry.id ? "Deleting..." : "Delete"}
                </button>
                {fb?.comment ? (
                  <div className="mt-4 rounded-2xl border border-[#d8cec2] bg-white p-4">
                    <p className="text-sm font-medium text-[#3f362e]">
                      Teacher feedback
                      {fb.teacherName ? ` · ${fb.teacherName}` : ""}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-[#5f564e]">
                      {fb.comment}
                    </p>
                    {fb.updated_at ? (
                      <p className="mt-2 text-xs text-[#8a7f74]">
                        {new Date(fb.updated_at).toLocaleString()}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
