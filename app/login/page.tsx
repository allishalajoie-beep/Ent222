import { Suspense } from "react";
import LoginForm from "@/components/LoginForm";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f4ede4]">
          <p className="text-[#6d655c]">Loading…</p>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
