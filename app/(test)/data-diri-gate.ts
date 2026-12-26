import { db } from "@/lib/firebase";
import { isDataDiriRequired } from "@/lib/navigation/guards";
import { doc, getDoc } from "firebase/firestore/lite";
import { SUB_TESTS, loadTestStatuses } from "./subtests";

// Dokumen hanya dibuat server saat Data Awal terkirim, jadi keberadaannya sudah cukup. Gagal baca dilempar ke
// pemanggil agar kandidat yang sudah mengisi tidak dianggap belum mengisi.
export async function loadFormProgress(uid: string): Promise<{ submitted: boolean; biodataSubmitted: boolean }> {
  const snapshot = await getDoc(doc(db, "personalDataSessions", uid));
  return { submitted: snapshot.exists(), biodataSubmitted: !!snapshot.data()?.biodataSubmittedAt };
}
export const loadDataDiriSubmitted = async (uid: string) => (await loadFormProgress(uid)).submitted;

// Untuk halaman tes, dipanggil setelah restoreBackup agar progres dari perangkat lain ikut terbaca.
// Status tes lain hanya dibaca bila Data Diri belum terkirim dan tes ini belum dimulai (hemat kuota Firestore).
export async function mustFillDataDiri(uid: string, testId: string): Promise<boolean> {
  if (SUB_TESTS.find((subTest) => subTest.id === testId)?.isInProgress(uid)) return false;
  if (await loadDataDiriSubmitted(uid)) return false;
  return isDataDiriRequired(false, await loadTestStatuses(uid));
}
