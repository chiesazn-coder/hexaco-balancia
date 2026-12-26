import { useCallback, useEffect, useRef, useState } from "react";
import { User, onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore/lite";
import { useRouter } from "next/navigation";
import { readBackup, restoreBackup, saveBackup, submitAnswers } from "@/lib/assessment/client";
import {
  formFromStored,
  normalizePersonalData,
  prefillFromProfile,
  todayInJakarta,
  upgradeForm,
  validPersonalDataBackup,
  type PersonalDataForm,
} from "@/lib/assessment/personal-data";
import { isProfileComplete } from "@/lib/assessment/profile";
import { isCompletedSession } from "@/lib/assessment/validation";
import { auth, db } from "@/lib/firebase";
import { DATA_DIRI_PATH, guardRedirect } from "@/lib/navigation/guards";
import { SAVE_DATA_DIRI_DRAFT_EVENT } from "./events";

// "data-diri" = Data Awal sebelum tes; "biodata" = Biodata Lengkap, melanjutkan Data Awal yang sudah terkirim.
export type FormStage = "data-diri" | "biodata";
type View = "checking" | "form" | "submitted" | "done";

// Draft tersimpan bila ada dan sah, atau isian awal. Email selalu mengikuti akun login.
function initialDraft(uid: string, stage: FormStage, base: PersonalDataForm, email: string) {
  let step = 0;
  let form = base;
  try {
    const raw = readBackup(uid, stage);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (validPersonalDataBackup(parsed)) ({ step, form } = parsed);
  } catch {
    // Cadangan rusak: mulai dari isian awal.
  }
  form = upgradeForm(form);
  return { step, form: { ...form, identitas: { ...form.identitas, email }, pernyataan: { ...form.pernyataan, tanggal: todayInJakarta() } } };
}

// Persetujuan diminta lagi untuk Biodata Lengkap karena mencakup data yang lebih banyak.
function continueFromStored(data: Record<string, unknown>): PersonalDataForm {
  const form = formFromStored(data) as unknown as PersonalDataForm;
  return { ...form, pernyataan: { ...form.pernyataan, setujuKebenaranData: false, setujuPemrosesanData: false } };
}

// Bentuk yang divalidasi dan dikirim. Data Awal tidak menampilkan "Nama jelas"; nilainya mengikuti nama lengkap.
export function finalForm(form: PersonalDataForm, stage: FormStage, email: string) {
  return normalizePersonalData({
    ...form,
    identitas: { ...form.identitas, email },
    pernyataan: {
      ...form.pernyataan,
      tanggal: todayInJakarta(),
      ...(stage === "data-diri" ? { namaJelas: form.identitas.namaLengkap } : {}),
    },
  });
}

// Memuat, mencadangkan, dan mengirim formulir kandidat; dipakai kedua tahap.
export function usePersonalDataForm(stage: FormStage) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>("checking");
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState<PersonalDataForm | null>(null);
  const [step, setStepState] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  // Salinan terbaru untuk penyimpanan cadangan (onBlur/ganti langkah) tanpa menunggu render.
  const formRef = useRef<PersonalDataForm | null>(null);
  const stepRef = useRef(0);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        router.replace(guardRedirect(stage, { signedIn: false })!);
        return;
      }
      try {
        const profile = await getDoc(doc(db, "hexacoCandidates", currentUser.uid));
        if (!active) return;
        const target = guardRedirect(stage, { signedIn: true, profileComplete: isProfileComplete(profile.data()) });
        if (target) {
          router.replace(target);
          return;
        }
        if (!currentUser.email) throw new Error("Akun ini tidak memiliki email. Silakan masuk dengan akun email atau Google.");
        const existing = await getDoc(doc(db, "personalDataSessions", currentUser.uid));
        if (!active) return;
        if (existing.exists() && !isCompletedSession("data-diri", existing.data(), currentUser.uid)) throw new Error("Data Anda perlu diperiksa tim HCGA.");
        if (isCompletedSession(stage, existing.data(), currentUser.uid)) {
          setUser(currentUser);
          setView("submitted");
          return;
        }
        if (stage === "biodata" && !existing.exists()) {
          router.replace(DATA_DIRI_PATH);
          return;
        }
        await restoreBackup(currentUser.uid, stage);
        if (!active) return;
        const base = existing.exists() ? continueFromStored(existing.data()) : prefillFromProfile(profile.data(), currentUser.email);
        const draft = initialDraft(currentUser.uid, stage, base, currentUser.email);
        formRef.current = draft.form;
        stepRef.current = draft.step;
        setForm(draft.form);
        setStepState(draft.step);
        setUser(currentUser);
        setView("form");
      } catch (caughtError) {
        console.error(caughtError);
        if (!active) return;
        setLoadError(caughtError instanceof Error ? caughtError.message : "Data belum dapat dimuat. Periksa koneksi Anda lalu coba kembali.");
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [router, stage]);

  const persist = useCallback(() => {
    if (!user || !formRef.current) return;
    saveBackup(user.uid, stage, { step: stepRef.current, form: formRef.current });
  }, [user, stage]);

  // Simpan draft saat header memintanya (lihat TestHeader) dan saat halaman ditutup, disembunyikan, atau
  // ditinggalkan. onBlur saja tidak cukup: Safari tidak memfokuskan tombol pilihan dan checkbox yang diklik.
  useEffect(() => {
    const persistWhenHidden = () => {
      if (document.visibilityState === "hidden") persist();
    };
    window.addEventListener(SAVE_DATA_DIRI_DRAFT_EVENT, persist);
    window.addEventListener("pagehide", persist);
    document.addEventListener("visibilitychange", persistWhenHidden);
    return () => {
      window.removeEventListener(SAVE_DATA_DIRI_DRAFT_EVENT, persist);
      window.removeEventListener("pagehide", persist);
      document.removeEventListener("visibilitychange", persistWhenHidden);
      persist();
    };
  }, [persist]);

  // Bar tombol bawah menempel di layar: saat kolom difokuskan (mis. keyboard HP muncul), browser menggulir
  // kolom itu ke atas bar, bukan di belakangnya.
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.scrollPaddingBottom;
    root.style.scrollPaddingBottom = "6rem";
    return () => {
      root.style.scrollPaddingBottom = previous;
    };
  }, []);

  const update = useCallback((change: (draft: PersonalDataForm) => void) => {
    if (!formRef.current) return;
    const next = structuredClone(formRef.current);
    change(next);
    formRef.current = next;
    setForm(next);
  }, []);

  const setStep = useCallback((next: number) => {
    stepRef.current = next;
    setStepState(next);
    persist();
  }, [persist]);

  // Mengirim bila `isValid` menerima formulir akhir; bila tidak, isian hanya dicadangkan.
  async function submit(isValid: (final: PersonalDataForm) => boolean) {
    if (!user?.email || !formRef.current) return;
    setSubmitError("");
    const final = finalForm(formRef.current, stage, user.email);
    if (!isValid(final)) {
      persist();
      return;
    }
    setIsSubmitting(true);
    try {
      await submitAnswers(user.uid, stage, final);
      formRef.current = null; // Sudah terkirim: jangan mencadangkan draft lagi.
      setView("done");
    } catch (caughtError) {
      console.error(caughtError);
      setSubmitError(caughtError instanceof Error ? caughtError.message : "Penyimpanan belum dapat dikonfirmasi. Tetap di halaman ini dan coba kirim ulang.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return { user, view, loadError, form, step, setStep, update, persist, submit, isSubmitting, submitError };
}
