"use client";

import { backupKey } from "@/lib/assessment/client";
import { ArrowRightIcon, DocumentTextIcon } from "@heroicons/react/24/outline";
import { useEffect, useState } from "react";
import { loadFormProgress } from "./data-diri-gate";

// Data Awal wajib terkirim sebelum tes pertama; Biodata Lengkap menyusul bila diminta HCGA. Keduanya bukan tes.
type SentStatus = "not_started" | "draft" | "submitted";
export type FormStatus = "loading" | "error" | { dataAwal: SentStatus; biodata: SentStatus };

function sentStatus(uid: string, test: "data-diri" | "biodata", submitted: boolean): SentStatus {
  if (submitted) return "submitted";
  try {
    return localStorage.getItem(backupKey(uid, test)) !== null ? "draft" : "not_started";
  } catch {
    return "not_started";
  }
}

// Gagal baca dibedakan dari belum diisi, agar kandidat yang sudah mengirim tidak diminta mengisi lagi.
export function useFormStatus(uid: string | null): FormStatus {
  const [status, setStatus] = useState<FormStatus>("loading");
  useEffect(() => {
    if (!uid) return;
    let active = true;
    setStatus("loading");
    loadFormProgress(uid)
      .then(({ submitted, biodataSubmitted }) => {
        if (active) setStatus({ dataAwal: sentStatus(uid, "data-diri", submitted), biodata: sentStatus(uid, "biodata", biodataSubmitted) });
      })
      .catch((readError) => {
        console.error(readError);
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [uid]);
  return status;
}

export default function FormCard({ stepLabel, title, description, openLabel, status, onOpen }: {
  stepLabel: string; title: string; description: string; openLabel: string; status: "loading" | "error" | SentStatus; onOpen: () => void;
}) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-white px-7 py-6 shadow-[0_10px_30px_rgba(44,50,60,.05)]">
      <div className="flex items-center gap-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-primary"><DocumentTextIcon className="h-6 w-6" aria-hidden="true" /></span>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">{stepLabel}</p>
          <h2 className="mt-1 text-lg font-bold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-500">{status === "submitted" ? "Terima kasih, data Anda sudah kami terima." : description}</p>
        </div>
      </div>
      {status === "loading" ? (
        <p className="text-sm text-slate-500">Memeriksa data...</p>
      ) : status === "error" ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-red-700">Status {title} belum dapat dimuat.</p>
          <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-[#052f68]">Coba Lagi</button>
        </div>
      ) : status === "submitted" ? (
        <span className="rounded-full bg-[#e7f1ea] px-4 py-1.5 text-sm font-bold text-[#3d7a4f]">Sudah terkirim</span>
      ) : (
        <button type="button" onClick={onOpen} className="flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-bold text-white transition hover:bg-[#bf4821] focus:outline-none focus:ring-4 focus:ring-orange-300/40">
          {status === "draft" ? "Lanjutkan Mengisi" : openLabel}
          <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </section>
  );
}
