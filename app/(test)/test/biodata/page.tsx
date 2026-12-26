"use client";

import { WIZARD_STEPS, personalDataIssues, type PersonalDataIssue } from "@/lib/assessment/personal-data";
import { HOME_PATH } from "@/lib/assessment/progress";
import { wizardStepStates } from "@/lib/assessment/wizard-status";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { FormLoadError, FormLoading, FormSent } from "../data-diri/FormStatus";
import { DATA_DIRI_COLUMNS, DATA_DIRI_WIDTH } from "../data-diri/layout-width";
import { STEP_INFO, StepMobileNav, StepSidebar, type NavStatus } from "../data-diri/StepNav";
import IdentitasStep from "../data-diri/steps/IdentitasStep";
import KeluargaStep from "../data-diri/steps/KeluargaStep";
import LainLainStep from "../data-diri/steps/LainLainStep";
import { InternStep, MinatStep, SosialStep } from "../data-diri/steps/MinatSosialInternStep";
import { PekerjaanStep, ReferensiStep } from "../data-diri/steps/PekerjaanReferensiStep";
import PendidikanStep from "../data-diri/steps/PendidikanStep";
import type { StepProps } from "../data-diri/steps/types";
import { finalForm, usePersonalDataForm } from "../data-diri/usePersonalDataForm";

const STEP_COMPONENTS: ((props: StepProps) => ReactNode)[] = [
  IdentitasStep, KeluargaStep, PendidikanStep, PekerjaanStep, ReferensiStep, MinatStep, SosialStep, InternStep, LainLainStep,
];

// Biodata Lengkap: diisi setelah tes bila diminta HCGA. Data Awal sudah terisi.
export default function BiodataPage() {
  const { user, view, loadError, form, step, setStep, update, persist, submit, isSubmitting, submitError } = usePersonalDataForm("biodata");
  // Setelah "Kirim" pertama, daftar kesalahan dihitung ulang setiap kali isian berubah.
  const [attempted, setAttempted] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  function goTo(nextStep: number) {
    setStep(Math.min(Math.max(nextStep, 0), WIZARD_STEPS - 1));
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Kesalahan selalu dihitung untuk status "Lengkap" di navigasi, tetapi baru ditampilkan setelah "Kirim" pertama.
  const allIssues: PersonalDataIssue[] = useMemo(
    () => (form && user?.email ? personalDataIssues(finalForm(form, "biodata", user.email)) : []),
    [form, user],
  );
  const issues = attempted ? allIssues : [];

  function send() {
    setAttempted(true);
    void submit((final) => personalDataIssues(final).length === 0);
  }

  if (loadError) return <FormLoadError message={loadError} />;
  if (view === "submitted" || view === "done") {
    return (
      <FormSent
        title={view === "done" ? "Terima kasih." : "Biodata sudah terkirim."}
        message={view === "done"
          ? "Biodata lengkap Anda telah tersimpan. Tim HCGA PT Balancia akan menghubungi Anda untuk proses selanjutnya."
          : "Biodata lengkap hanya dapat dikirim satu kali. Hubungi tim HCGA PT Balancia bila ada data yang perlu diperbaiki."}
        actionLabel="Kembali ke Beranda"
        actionHref={HOME_PATH}
      />
    );
  }
  if (view === "checking" || !form) return <FormLoading />;

  const StepComponent = STEP_COMPONENTS[step];
  const isLast = step === WIZARD_STEPS - 1;
  const issueSteps = Array.from(new Set(issues.map((issue) => issue.step)));
  const stepIssues = issues.filter((issue) => issue.step === step).map((issue) => issue.label);
  const stepStates = wizardStepStates(form, allIssues);
  const navStatuses: NavStatus[] = stepStates.map((state) =>
    attempted && state.hasIssue ? "error" : state.complete ? "complete" : state.filled ? "partial" : "empty");
  const completeCount = stepStates.filter((state) => state.complete).length;
  const navProps = { step, statuses: navStatuses, completeCount, onSelect: goTo };

  return (
    <main className="pb-28">
      <div ref={topRef} className={DATA_DIRI_WIDTH + " " + DATA_DIRI_COLUMNS + " scroll-mt-4 py-6 sm:py-8 lg:items-start lg:py-10"}>
        <StepSidebar {...navProps} />

        <div className="min-w-0">
          <StepMobileNav {...navProps} />

          <div className="mt-6 lg:mt-0">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{"Langkah " + (step + 1) + " dari " + WIZARD_STEPS}</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{STEP_INFO[step].label}</h1>
            <div className="mt-2 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
              <p className="text-base leading-6 text-slate-500">{STEP_INFO[step].description}</p>
              <p className="shrink-0 text-sm text-slate-500"><span className="font-bold text-red-600">*</span> Wajib diisi</p>
            </div>
          </div>

          {stepIssues.length > 0 && !isLast && (
            <div role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 sm:p-5">
              <p className="text-sm font-bold text-red-800">Langkah ini perlu diperbaiki:</p>
              <ul className="mt-2 list-disc pl-5 text-sm text-red-700">
                {stepIssues.map((label) => <li key={label}>{label}</li>)}
              </ul>
            </div>
          )}

          <div className="mt-6" onBlur={persist}>
            <StepComponent form={form} update={update} issues={stepIssues} />
          </div>

          {isLast && issues.length > 0 && (
            <div role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-5">
              <p className="text-sm font-bold text-red-800">Masih ada isian yang perlu dilengkapi atau diperbaiki:</p>
              <div className="mt-3 space-y-3">
                {issueSteps.map((issueStep) => (
                  <div key={issueStep}>
                    <button type="button" onClick={() => goTo(issueStep)} className="text-sm font-semibold text-red-800 underline">
                      {"Langkah " + (issueStep + 1) + " · " + STEP_INFO[issueStep].label}
                    </button>
                    <ul className="mt-1 list-disc pl-5 text-sm text-red-700">
                      {issues.filter((issue) => issue.step === issueStep).map((issue) => <li key={issue.label}>{issue.label}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
          {submitError && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{submitError}</p>}
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-10 border-t border-slate-200 bg-white/95 backdrop-blur">
        {/* Desktop: tombol sejajar dengan kolom kanan (kartu langkah); layar sempit: di tengah selebar konten. */}
        <div className={DATA_DIRI_WIDTH + " " + DATA_DIRI_COLUMNS}>
          <div className="flex items-center justify-between gap-3 py-3 lg:col-start-2">
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              disabled={step === 0}
              className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Kembali
            </button>
            {isLast ? (
              <button
                type="button"
                onClick={send}
                disabled={isSubmitting}
                className="rounded-xl bg-accent px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#bf4821] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? "Mengirim..." : "Kirim"}
              </button>
            ) : (
              <button type="button" onClick={() => goTo(step + 1)} className="rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#052f68]">
                Lanjut
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
