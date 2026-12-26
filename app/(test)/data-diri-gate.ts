import { db } from "@/lib/firebase";
import { isDataDiriRequired } from "@/lib/navigation/guards";
import { doc, getDoc } from "firebase/firestore/lite";
import { SUB_TESTS, loadTestStatuses } from "./subtests";

// Dokumen hanya dibuat server saat formulir terkirim, jadi keberadaannya sudah cukup. Gagal baca dilempar ke
// pemanggil agar kandidat yang sudah mengisi tidak dianggap belum mengisi.
export async function loadDataDiriSubmitted(uid: string): Promise<boolean> {
  return (await getDoc(doc(db, "personalDataSessions", uid))).exists();
}

// Untuk halaman tes, dipanggil setelah restoreBackup agar progres dari perangkat lain ikut terbaca.
// Status tes lain hanya dibaca bila Data Diri belum terkirim dan tes ini belum dimulai (hemat kuota Firestore).
export async function mustFillDataDiri(uid: string, testId: string): Promise<boolean> {
  if (SUB_TESTS.find((subTest) => subTest.id === testId)?.isInProgress(uid)) return false;
  if (await loadDataDiriSubmitted(uid)) return false;
  return isDataDiriRequired(false, await loadTestStatuses(uid));
}
