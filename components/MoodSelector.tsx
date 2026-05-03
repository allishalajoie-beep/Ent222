"use client";

import { useEffect, useState } from "react";
import { isStudentLikeRole } from "@/lib/auth";
import { getSupabaseClient } from "@/lib/supabaseClient";

const MOOD_OPTIONS = ["Great", "Okay", "Stressed", "Sad", "Angry"] as const;

export default function MoodSelector() {
  const [selected, setSelected] = useState("");
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let loadingLatest = false;

    async function loadLatestMood() {
      if (loadingLatest) return;
      loadingLatest = true;
      const supabase = getSupabaseClient();
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || cancelled) return;

        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();

        if (!profile?.role || !isStudentLikeRole(profile.role)) return;

        const { data, error } = await supabase
          .from("mood_checkins")
          .select("mood")
          .eq("student_id", user.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (cancelled || error || !data?.mood) return;
        setSelected(data.mood);
      } catch (e: unknown) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "";
        if (
          msg.includes("Lock") ||
          msg.includes("lock:sb-") ||
          msg.includes("released because another request stole it")
        ) {
          // Dev/StrictMode auth lock contention can happen briefly; avoid noisy unhandled errors.
          return;
        }
        if (!cancelled) {
          setStatus("Could not load your last mood.");
        }
      } finally {
        loadingLatest = false;
      }
    }

    loadLatestMood();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleSelectMood(mood: string) {
    setSelected(mood);
    setStatus(`Selected mood: ${mood}. Click confirm to submit.`);
  }

  async function handleConfirmSubmit() {
    if (!selected) {
      setStatus("Please select a mood first.");
      return;
    }

    setSubmitting(true);
    setStatus("Saving...");

    try {
      const supabase = getSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setStatus("Please sign in to save your mood.");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (!profile?.role || !isStudentLikeRole(profile.role)) {
        setStatus("Only student accounts can save mood check-ins.");
        return;
      }

      const { error } = await supabase.from("mood_checkins").insert({
        mood: selected,
        student_id: user.id,
      });

      if (error) throw error;
      setStatus(`Saved mood: ${selected}`);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "";
      if (
        msg.includes("Lock") ||
        msg.includes("lock:sb-") ||
        msg.includes("released because another request stole it")
      ) {
        setStatus("Session is syncing. Please try again.");
        return;
      }
      setStatus("Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-3xl border border-[#c9beb1] bg-white p-6">
      <h2 className="text-2xl font-semibold">How are you feeling today?</h2>

      <div className="mt-6 flex flex-wrap gap-3">
        {MOOD_OPTIONS.map((mood) => (
          <button
            key={mood}
            type="button"
            onClick={() => handleSelectMood(mood)}
            className={`rounded-full px-5 py-3 ${
              selected === mood
                ? "bg-[#3f362e] text-white"
                : "border border-[#5f564e] text-[#3f362e]"
            }`}
          >
            {mood}
          </button>
        ))}
      </div>

      <p className="mt-6 text-lg text-[#6d655c]">
        Selected mood: {selected || "None"}
      </p>

      <button
        type="button"
        disabled={!selected || submitting}
        onClick={handleConfirmSubmit}
        className="mt-4 rounded-2xl bg-[#3f362e] px-5 py-3 text-white disabled:opacity-60"
      >
        {submitting ? "Submitting..." : "Confirm submit"}
      </button>

      <p className="mt-2 text-base text-[#8a7f74]">{status}</p>
    </div>
  );
}
