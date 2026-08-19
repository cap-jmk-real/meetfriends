"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");
      const from = searchParams.get("from");
      const target =
        from && from.startsWith("/") && !from.startsWith("//") ? from : "/";
      router.replace(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,_#f5d76e33,_transparent_55%),linear-gradient(160deg,#e8e2d6,#d9d0c0)] px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm space-y-6 border border-[#cfc8bc] bg-[#f7f2e9]/90 p-8 shadow-sm backdrop-blur"
      >
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight text-[#1a1a1a]">
            MeetFriends
          </h1>
          <p className="mt-1 text-sm text-[#5c564c]">
            Friends-only access for Berlin meetups.
          </p>
        </div>
        <label className="block space-y-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7a7368]">
            Password
          </span>
          <input
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border border-[#cfc8bc] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1a1a1a]"
          />
        </label>
        {error && (
          <p className="text-sm text-[#9b2226]" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={loading || !password}
          className="w-full bg-[#1a1a1a] py-2.5 text-sm font-medium text-white disabled:opacity-40"
        >
          {loading ? "Checking…" : "Enter"}
        </button>
      </form>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
