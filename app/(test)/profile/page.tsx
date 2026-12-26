"use client";

import { auth, db } from "@/lib/firebase";
import { UserIcon } from "@heroicons/react/24/outline";
import { User, onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore/lite";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { guardRedirect } from "@/lib/navigation/guards";
import { readNextParam } from "@/lib/navigation/next-path";
import { EDUCATION_OPTIONS, GENDER_OPTIONS, MAX_AGE, MAX_NAME_LENGTH, MIN_AGE, birthDateRange, isProfileComplete, isValidBirthDate } from "@/lib/assessment/profile";

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [nama, setNama] = useState("");
  const [jenisKelamin, setJenisKelamin] = useState("");
  const [pendidikan, setPendidikan] = useState("");
  const [tanggalLahir, setTanggalLahir] = useState("");
  const hasSubmittedRef = useRef(false);
  const hasCreatedAtRef = useRef(false);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        router.replace(guardRedirect("profile", { signedIn: false })!);
        return;
      }

      try {
        const snapshot = await getDoc(doc(db, "hexacoCandidates", currentUser.uid));
        if (!active) return;
        const data = snapshot.exists() ? snapshot.data() : undefined;
        // Hub dan halaman tes mengarahkan ke sini selama profil belum lengkap, jadi pengalihan balik ke hub
        // hanya boleh berdasarkan kelengkapan yang sama; bila tidak, keduanya saling mengalihkan tanpa henti.
        const target = guardRedirect("profile", { signedIn: true, profileComplete: isProfileComplete(data), next: readNextParam() });
        if (target) {
          router.replace(target);
          return;
        }
        hasSubmittedRef.current = data?.hasSubmitted === true;
        hasCreatedAtRef.current = data?.createdAt != null;
        // Profil sudah ada tetapi belum lengkap: isi ulang form agar kandidat tinggal melengkapi field yang kurang.
        if (typeof data?.nama === "string") setNama(data.nama);
        if ((GENDER_OPTIONS as readonly unknown[]).includes(data?.jenisKelamin)) setJenisKelamin(data?.jenisKelamin);
        if ((EDUCATION_OPTIONS as readonly unknown[]).includes(data?.pendidikan)) setPendidikan(data?.pendidikan);
        if (isValidBirthDate(data?.tanggalLahir)) setTanggalLahir(data?.tanggalLahir);
        setUser(currentUser);
        setIsChecking(false);
      } catch (caughtError) {
        console.error(caughtError);
        if (!active) return;
        setUser(currentUser);
        setError("Data peserta belum dapat diperiksa. Silakan coba kembali.");
        setIsChecking(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [router]);

  const birthRange = useMemo(() => birthDateRange(), []);
  const birthDateError = tanggalLahir !== "" && !isValidBirthDate(tanggalLahir)
    ? `Tanggal lahir tidak valid. Usia peserta harus ${MIN_AGE}–${MAX_AGE} tahun.`
    : "";
  const isFormValid = isProfileComplete({ nama, jenisKelamin, pendidikan, tanggalLahir });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isFormValid) return;
    if (!user) {
      router.replace("/login");
      return;
    }

    setError("");
    setIsSaving(true);
    try {
      await setDoc(doc(db, "hexacoCandidates", user.uid), {
        nama: nama.trim(),
        jenisKelamin,
        pendidikan,
        tanggalLahir,
        email: user.email,
        // Jangan menimpa status HEXACO yang sudah terkirim; rules menolak true -> false.
        ...(hasSubmittedRef.current ? {} : { hasSubmitted: false }),
        // Rules mempertahankan waktu pendaftaran asli; hanya profil baru/lama tanpa createdAt yang mengisinya.
        ...(hasCreatedAtRef.current ? {} : { createdAt: serverTimestamp() }),
      }, { merge: true });
      router.replace(guardRedirect("profile", { signedIn: true, profileComplete: true, next: readNextParam() })!);
    } catch (caughtError) {
      console.error(caughtError);
      setError("Profil gagal disimpan. Periksa koneksi Anda lalu coba kembali.");
      setIsSaving(false);
    }
  }

  if (isChecking) {
    return <main className="grid min-h-[calc(100vh-65px)] place-items-center px-5"><p className="text-sm font-medium text-slate-500">Memeriksa data peserta...</p></main>;
  }

  return (
    <main className="mx-auto max-w-xl px-5 py-10 sm:py-14">
      <div className="rounded-3xl bg-white p-7 shadow-[0_18px_60px_rgba(6,59,130,.09)] sm:p-10">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-primary"><UserIcon className="h-6 w-6" aria-hidden="true" /></div>
        <h1 className="mt-6 text-3xl font-bold tracking-tight text-primary">Profil Singkat</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Lengkapi informasi berikut untuk memulai. Setelah ini Anda akan melengkapi Data Awal, lalu mengerjakan tes.</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="nama" className="mb-2 block text-sm font-semibold text-slate-700">Nama Lengkap</label>
            <input id="nama" name="nama" type="text" autoComplete="name" required maxLength={MAX_NAME_LENGTH} value={nama} onChange={(event) => setNama(event.target.value)} className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-primary focus:ring-4 focus:ring-blue-100" />
          </div>
          <div>
            <label htmlFor="jenisKelamin" className="mb-2 block text-sm font-semibold text-slate-700">Jenis Kelamin</label>
            <select id="jenisKelamin" name="jenisKelamin" required value={jenisKelamin} onChange={(event) => setJenisKelamin(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition focus:border-primary focus:ring-4 focus:ring-blue-100">
              <option value="" disabled>Pilih jenis kelamin</option>
              {GENDER_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="pendidikan" className="mb-2 block text-sm font-semibold text-slate-700">Pendidikan Terakhir</label>
            <select id="pendidikan" name="pendidikan" required value={pendidikan} onChange={(event) => setPendidikan(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition focus:border-primary focus:ring-4 focus:ring-blue-100">
              <option value="" disabled>Pilih pendidikan terakhir</option>
              {EDUCATION_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tanggalLahir" className="mb-2 block text-sm font-semibold text-slate-700">Tanggal Lahir</label>
            <input id="tanggalLahir" name="tanggalLahir" type="date" autoComplete="bday" required min={birthRange.min} max={birthRange.max} aria-invalid={birthDateError !== ""} aria-describedby={birthDateError ? "tanggalLahirError" : undefined} value={tanggalLahir} onChange={(event) => setTanggalLahir(event.target.value)} className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-primary focus:ring-4 focus:ring-blue-100" />
            {birthDateError && <p id="tanggalLahirError" className="mt-2 text-sm text-red-700">{birthDateError}</p>}
          </div>

          {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          <button type="submit" disabled={isSaving || !isFormValid} className="w-full rounded-xl bg-primary px-5 py-3 font-semibold text-white transition hover:bg-[#052f68] focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60">
            {isSaving ? "Menyimpan..." : "Lanjut ke Tes"}
          </button>
        </form>
      </div>
    </main>
  );
}
