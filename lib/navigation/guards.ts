// Tabel pengalihan halaman kandidat (murni, tanpa Firebase) agar setiap barisnya bisa diuji.
import { HOME_PATH, type TestStatus } from "../assessment/progress";
import { withNext } from "./next-path";

export const DATA_DIRI_PATH = "/test/data-diri"; // Data Awal, sebelum tes
export const BIODATA_PATH = "/test/biodata"; // Biodata Lengkap, setelah diminta HCGA

export type GuardedPage = "beranda" | "test-hub" | "profile" | "data-diri" | "biodata";
export type GuardState =
  | { signedIn: false }
  | { signedIn: true; profileComplete: boolean; allTestsDone?: boolean; dataDiriRequired?: boolean; next?: string | null };

// Tujuan pengalihan untuk `page` pada keadaan `state`, atau null bila kandidat tetap di halaman itu.
// - Belum login: ke /login (kedua formulir kandidat membawa ?next= agar kandidat kembali ke formulir).
// - Profil belum lengkap: ke /profile (formulir membawa ?next=). Halaman profil sendiri tetap dibuka.
// - Profil sudah lengkap di halaman profil: ke ?next= yang sah, atau beranda.
// - Hub selama Data Awal masih wajib diisi (lihat isDataDiriRequired): ke formulir Data Awal.
// - Hub dengan semua tes selesai: ke /thankyou (yang kemudian logout). Beranda tidak pernah mengalihkan,
//   agar kandidat yang sudah menyelesaikan semua tes tetap bisa masuk tanpa ter-logout otomatis.
export function guardRedirect(page: GuardedPage, state: GuardState): string | null {
  const back = page === "data-diri" ? DATA_DIRI_PATH : page === "biodata" ? BIODATA_PATH : null;
  if (!state.signedIn) return withNext("/login", back);
  if (page === "profile") return state.profileComplete ? state.next ?? HOME_PATH : null;
  if (!state.profileComplete) return withNext("/profile", back);
  if (page === "test-hub" && state.allTestsDone) return "/thankyou";
  if (page === "test-hub" && state.dataDiriRequired) return DATA_DIRI_PATH;
  return null;
}

// Data Awal harus terkirim sebelum tes pertama dimulai. Kandidat yang sudah memulai atau menyelesaikan tes
// sebelum aturan ini berlaku tetap boleh melanjutkan.
export const isDataDiriRequired = (submitted: boolean, statuses: readonly TestStatus[]) =>
  !submitted && statuses.every((status) => status === "available");

// Setelah membuat akun baru: selalu isi profil dulu, membawa ?next= bila ada.
export const afterRegisterDestination = (next: string | null) => withNext("/profile", next);
