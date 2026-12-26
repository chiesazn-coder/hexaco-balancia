"use client";

import { LIMITS, initialDataIssues } from "@/lib/assessment/personal-data";
import { HOME_PATH, testCardState } from "@/lib/assessment/progress";
import { BanknotesIcon, DocumentCheckIcon, MapPinIcon, UserIcon } from "@heroicons/react/24/outline";
import { useEffect, useMemo, useRef, useState } from "react";
import { loadTestStatuses } from "../../subtests";
import { ChoiceField, DateField, Grid, MoneyField, NumberIdField, Section, TextAreaField, TextField, fieldError } from "./fields";
import { FormLoadError, FormLoading, FormSent } from "./FormStatus";
import { AgamaField, AlamatDomisiliField } from "./steps/IdentitasStep";
import { Persetujuan } from "./steps/LainLainStep";
import { finalForm, usePersonalDataForm } from "./usePersonalDataForm";

// Data Awal: satu halaman pendek yang wajib terkirim sebelum tes pertama. Sisa biodata diisi di /test/biodata.
export default function DataAwalPage() {
  const { user, view, loadError, form, update, persist, submit, isSubmitting, submitError } = usePersonalDataForm("data-diri");
  const [attempted, setAttempted] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);
  // null = belum diketahui (atau gagal dibaca): layar akhir hanya menawarkan Beranda. Hub tidak ditawarkan bila
  // semua tes selesai, karena hub akan mengalihkan ke halaman terima kasih lalu logout.
  const [testsRemaining, setTestsRemaining] = useState<boolean | null>(null);
  const isSent = view === "submitted" || view === "done";

  useEffect(() => {
    if (!user || !isSent) return;
    let active = true;
    loadTestStatuses(user.uid)
      .then((statuses) => { if (active) setTestsRemaining(testCardState(statuses) !== "done"); })
      .catch((readError) => console.error(readError));
    return () => {
      active = false;
    };
  }, [user, isSent]);

  const issues = useMemo(
    () => (attempted && form && user?.email ? initialDataIssues(finalForm(form, "data-diri", user.email)).map((issue) => issue.label) : []),
    [attempted, form, user],
  );

  function send() {
    setAttempted(true);
    void submit((final) => {
      const valid = initialDataIssues(final).length === 0;
      if (!valid) requestAnimationFrame(() => alertRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
      return valid;
    });
  }

  if (loadError) return <FormLoadError message={loadError} />;
  if (isSent) {
    return (
      <FormSent
        title={view === "done" ? "Terima kasih." : "Data awal sudah terkirim."}
        message={(view === "done" ? "Data awal Anda telah tersimpan." : "Hubungi tim HCGA PT Balancia bila ada data yang perlu diperbaiki.") + (testsRemaining === true
          ? " Langkah berikutnya: kerjakan Tes Psikotes."
          : testsRemaining === false ? " Tim HCGA PT Balancia akan menghubungi Anda untuk proses selanjutnya." : "")}
        actionLabel={testsRemaining ? "Lanjut ke Tes Psikotes" : "Kembali ke Beranda"}
        actionHref={testsRemaining ? "/test-hub" : HOME_PATH}
      />
    );
  }
  if (view === "checking" || !form) return <FormLoading />;

  const i = form.identitas;
  const err = (label: string, value: string | boolean) => fieldError(issues, label, value);
  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:py-10">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Data Awal</h1>
      <div className="mt-2 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
        <p className="text-base leading-6 text-slate-500">Isi sesuai KTP sebelum mengerjakan tes. Isian tersimpan otomatis.</p>
        <p className="shrink-0 text-sm text-slate-500"><span className="font-bold text-red-600">*</span> Wajib diisi</p>
      </div>

      <div className="mt-6 space-y-6" onBlur={persist}>
        <Section title="Informasi Pribadi" description="Data dasar sesuai dokumen resmi." icon={UserIcon}>
          <TextField label="Nama lengkap" required value={i.namaLengkap} max={LIMITS.fullName} placeholder="Sesuai KTP, tanpa gelar" error={err("Nama lengkap", i.namaLengkap.trim())} onChange={(v) => update((f) => { f.identitas.namaLengkap = v; })} />
          <Grid>
            <TextField label="Tempat lahir" required value={i.tempatLahir} max={LIMITS.name} placeholder="Kota atau kabupaten" error={err("Tempat lahir", i.tempatLahir.trim())} onChange={(v) => update((f) => { f.identitas.tempatLahir = v; })} />
            <DateField label="Tanggal lahir" required value={i.tanggalLahir} error={err("Tanggal lahir (usia 15–70 tahun)", i.tanggalLahir)} onChange={(v) => update((f) => { f.identitas.tanggalLahir = v; })} />
            <ChoiceField
              label="Jenis kelamin"
              required
              value={i.jenisKelamin}
              options={[{ value: "L", label: "Laki-laki" }, { value: "P", label: "Perempuan" }]}
              error={err("Jenis kelamin", i.jenisKelamin ?? "")}
              onChange={(v) => update((f) => { f.identitas.jenisKelamin = v; })}
            />
            <AgamaField form={form} update={update} issues={issues} />
            <NumberIdField label="Nomor KTP (NIK)" required value={i.noKtp} placeholder="16 digit" error={err("Nomor KTP/NIK (16 digit)", i.noKtp)} onChange={(v) => update((f) => { f.identitas.noKtp = v; })} />
          </Grid>
        </Section>

        <Section title="Alamat & Kontak" description="Alamat KTP, tempat tinggal saat ini, dan nomor yang aktif." icon={MapPinIcon}>
          <TextAreaField label="Alamat sesuai KTP" required value={i.alamatTetap.alamat} max={LIMITS.address} rows={2} placeholder="Jalan, nomor rumah, RT/RW, kelurahan, kecamatan, kota" error={err("Alamat sesuai KTP (minimal 5 karakter)", i.alamatTetap.alamat.trim())} onChange={(v) => update((f) => { f.identitas.alamatTetap.alamat = v; })} />
          <AlamatDomisiliField form={form} update={update} issues={issues} />
          <Grid>
            <NumberIdField label="Nomor handphone" required tel value={i.noHandphone} placeholder="08xx atau +62" error={err("Nomor handphone (10–15 digit)", i.noHandphone)} onChange={(v) => update((f) => { f.identitas.noHandphone = v; })} />
            <TextField label="Email" required type="email" readOnly value={i.email} max={LIMITS.email} hint="Sesuai akun yang dipakai login." onChange={() => undefined} />
          </Grid>
        </Section>

        <Section title="Harapan Gaji" description="Gaji per bulan yang Anda harapkan." icon={BanknotesIcon}>
          <MoneyField label="Gaji yang diharapkan" required suffix="/ bulan" value={form.intern.gajiDiharapkan} error={err("Gaji yang diharapkan", form.intern.gajiDiharapkan === null ? "" : String(form.intern.gajiDiharapkan))} onChange={(v) => update((f) => { f.intern.gajiDiharapkan = v; })} />
        </Section>

        <Section title="Pernyataan" description="Baca, lalu centang kedua pernyataan sebelum mengirim." icon={DocumentCheckIcon}>
          <Persetujuan form={form} update={update} issues={issues} />
        </Section>
      </div>

      {issues.length > 0 && (
        <div ref={alertRef} role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-5">
          <p className="text-sm font-bold text-red-800">Masih ada isian yang perlu dilengkapi atau diperbaiki:</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-red-700">{issues.map((label) => <li key={label}>{label}</li>)}</ul>
        </div>
      )}
      {submitError && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{submitError}</p>}
      <div className="mt-6 flex justify-end">
        <button type="button" onClick={send} disabled={isSubmitting} className="w-full rounded-xl bg-accent px-8 py-3 text-base font-bold text-white transition hover:bg-[#bf4821] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto">
          {isSubmitting ? "Mengirim..." : "Kirim Data Awal"}
        </button>
      </div>
    </main>
  );
}
