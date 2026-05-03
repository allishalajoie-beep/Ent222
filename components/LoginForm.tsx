"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { UserRole } from "@/lib/auth";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { homePathForRole, safeInternalPath } from "@/lib/routing";

const ROLES: { id: UserRole; label: string }[] = [
  { id: "student", label: "Student" },
  { id: "normaluser", label: "Normal User" },
  { id: "teacher", label: "Teacher" },
  { id: "parent", label: "Parent" },
];

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [role, setRole] = useState<UserRole>("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [signupHint, setSignupHint] = useState("");

  async function verifyRoleMatches(userId: string, expected: UserRole) {
    const supabase = getSupabaseClient();
    const { data: profile, error: pErr } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    if (pErr || !profile) {
      await supabase.auth.signOut();
      setError("Profile not found. Complete sign-up or contact support.");
      return false;
    }

    if (profile.role !== expected) {
      await supabase.auth.signOut();
      setError(
        `This account is registered as ${profile.role}, not ${expected}. Pick the matching role.`,
      );
      return false;
    }
    return true;
  }

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const supabase = getSupabaseClient();
      const { data, error: signErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signErr || !data.user) {
        setError(signErr?.message ?? "Sign in failed.");
        return;
      }

      const ok = await verifyRoleMatches(data.user.id, role);
      if (!ok) return;

      const dest = safeInternalPath(nextParam, homePathForRole(role));
      router.push(dest);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSignupHint("");
    setLoading(true);

    try {
      const supabase = getSupabaseClient();
      const { data, error: signErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            role,
            full_name: fullName.trim() || undefined,
          },
        },
      });

      if (signErr) {
        setError(signErr.message);
        return;
      }

      if (data.user && data.session) {
        const ok = await verifyRoleMatches(data.user.id, role);
        if (!ok) return;
        const dest = safeInternalPath(nextParam, homePathForRole(role));
        router.push(dest);
        router.refresh();
        return;
      }

      setSignupHint(
        "Check your email to confirm your account, then sign in with the same role you selected.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4ede4] px-4">
      <div className="w-full max-w-md rounded-3xl border border-[#d8cec2] bg-white p-8 shadow-sm">
        <h1 className="text-4xl font-semibold">
          {mode === "signin" ? "Welcome back" : "Create account"}
        </h1>
        <p className="mt-3 text-[#6d655c]">
          Choose how you use Student Support — you can link accounts after
          signing in.
        </p>

        <div className="mt-6 flex rounded-2xl bg-[#f2ece4] p-1">
          <button
            type="button"
            onClick={() => setMode("signin")}
            className={`flex-1 rounded-xl py-2 text-sm font-medium ${
              mode === "signin" ? "bg-white shadow-sm" : "text-[#6d655c]"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => setMode("signup")}
            className={`flex-1 rounded-xl py-2 text-sm font-medium ${
              mode === "signup" ? "bg-white shadow-sm" : "text-[#6d655c]"
            }`}
          >
            Register
          </button>
        </div>

        <p className="mt-6 text-sm font-medium text-[#3f362e]">I am a</p>
        <div className="mt-2 flex gap-2">
          {ROLES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRole(r.id)}
              className={`flex-1 rounded-2xl border px-3 py-3 text-sm font-medium ${
                role === r.id
                  ? "border-[#3f362e] bg-[#3f362e] text-white"
                  : "border-[#c9beb1] text-[#3f362e]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <form
          className="mt-8 space-y-4"
          onSubmit={mode === "signin" ? handleSignIn : handleSignUp}
        >
          {mode === "signup" && (
            <input
              type="text"
              placeholder="Full name (optional)"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-2xl border border-[#c9beb1] px-4 py-3 outline-none"
            />
          )}
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-2xl border border-[#c9beb1] px-4 py-3 outline-none"
          />
          <input
            type="password"
            required
            autoComplete={
              mode === "signin" ? "current-password" : "new-password"
            }
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-2xl border border-[#c9beb1] px-4 py-3 outline-none"
          />

          {error ? (
            <p className="text-sm text-red-600">{error}</p>
          ) : null}
          {signupHint ? (
            <p className="text-sm text-[#6d655c]">{signupHint}</p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-[#3f362e] px-5 py-3 text-white disabled:opacity-60"
          >
            {loading
              ? "Please wait…"
              : mode === "signin"
                ? "Sign in"
                : "Create account"}
          </button>
        </form>
      </div>
    </main>
  );
}
