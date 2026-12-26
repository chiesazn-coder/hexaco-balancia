"use client";

import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

function CenteredMessage({ children }: { children: ReactNode }) {
  return <main className="grid min-h-[calc(100vh-65px)] place-items-center px-5 py-10">{children}</main>;
}

export const FormLoading = () => <CenteredMessage><p className="text-sm font-medium text-slate-500">Menyiapkan formulir...</p></CenteredMessage>;

export function FormLoadError({ message }: { message: string }) {
  return (
    <CenteredMessage>
      <div className="max-w-md text-center">
        <p role="alert" className="text-sm text-red-700">{message}</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#052f68]">Coba Lagi</button>
      </div>
    </CenteredMessage>
  );
}

// Layar setelah formulir terkirim.
export function FormSent({ title, message, actionLabel, actionHref }: { title: string; message: string; actionLabel: string; actionHref: string }) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await signOut(auth);
      router.replace("/login");
    } catch (caughtError) {
      console.error(caughtError);
      setIsSigningOut(false);
    }
  }

  return (
    <CenteredMessage>
      <section className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-[0_18px_60px_rgba(6,59,130,.09)] sm:p-10">
        <h1 className="text-2xl font-bold tracking-tight text-primary">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{message}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button type="button" onClick={() => router.push(actionHref)} className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#052f68]">{actionLabel}</button>
          <button type="button" onClick={() => void handleSignOut()} disabled={isSigningOut} className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">
            {isSigningOut ? "Keluar..." : "Keluar"}
          </button>
        </div>
      </section>
    </CenteredMessage>
  );
}
