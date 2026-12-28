import "server-only";
import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { isProfileComplete } from "../assessment/profile";
import { normalizePersonalData, sameEmail, todayInJakarta, type PersonalDataForm } from "../assessment/personal-data";
import { COLLECTIONS, isFormTest, isRecord, isCompletedSession, validAnswers, validDraft, type TestId } from "../assessment/validation";
import { scoreIst, type IstAnswers } from "../ist/scorer";
import { scoreKraepelin } from "../kraepelin/scorer";
import { GRID } from "../kraepelin/grid";
import { calculateAll } from "../hexaco/calculator";
import type { Response as HexacoAnswers } from "../types/hexaco";
import { HttpError } from "./assessment-http";

export const validDeviceId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9-]{16,64}$/.test(value);

export function progressRef(db: Firestore, uid: string, test: TestId) {
  return db.doc(`assessmentProgress/${uid}/tests/${test}`);
}

// Only the validated form sections are stored, with ID numbers normalized to digits. The account email and the
// declaration date (server clock, Asia/Jakarta) are set here.
function storedForm(answers: PersonalDataForm, accountEmail: string | undefined) {
  const form = normalizePersonalData(answers);
  return { ...form, identitas: { ...form.identitas, email: accountEmail }, pernyataan: { ...form.pernyataan, tanggal: todayInJakarta() } };
}

// The fixed document ID and transaction make retries (including lost responses) idempotent.
// accountEmail comes from the verified ID token; the candidate form must carry the same email.
export async function submitAssessment(db: Firestore, uid: string, test: TestId, body: unknown, accountEmail?: string) {
  if (!isRecord(body) || Object.keys(body).some(k => !["answers", "startedAt"].includes(k)) || !validAnswers(test, body.answers)) {
    throw new HttpError(400, isFormTest(test) ? "Isian belum lengkap atau formatnya tidak valid. Muat ulang halaman lalu periksa kembali." : "Jawaban tidak lengkap atau format jawaban tidak valid.");
  }
  if (isFormTest(test) && !sameEmail((body.answers as PersonalDataForm).identitas.email, accountEmail)) {
    throw new HttpError(400, "Email harus sama dengan email akun yang dipakai login.");
  }
  const start = body.startedAt;
  if (start !== undefined && start !== null && !(typeof start === "number" && Number.isFinite(start) && start > 0)) {
    throw new HttpError(400, "Waktu mulai tidak valid.");
  }
  // A device clock that runs fast puts the start time in the future. The official start time comes from the
  // server, so drop the device value instead of rejecting a finished test.
  const clientStart = typeof start === "number" && start <= Date.now() ? start : null;
  const target = db.doc(`${COLLECTIONS[test]}/${uid}`);
  const candidateRef = db.doc(`hexacoCandidates/${uid}`);
  const draftRef = progressRef(db, uid, test);
  return db.runTransaction(async tx => {
    const [existing, candidate, draft] = await Promise.all([tx.get(target), tx.get(candidateRef), tx.get(draftRef)]);
    // Preserve legacy random HEXACO document IDs; never generate a second result.
    const legacyId = test === "hexaco" && candidate.data()?.hasSubmitted === true ? candidate.data()?.sessionId : null;
    if (typeof legacyId === "string" && legacyId !== uid && !legacyId.includes("/")) {
      const legacy = await tx.get(db.doc(`hexacoSessions/${legacyId}`));
      if (!isCompletedSession(test, legacy.data(), uid)) throw new HttpError(409, "Hasil lama perlu diperiksa tim HCGA.");
      tx.delete(draftRef);
      return { completed: true, alreadySubmitted: true };
    }
    if (test === "biodata") {
      // Second stage: completes the document created by Data Awal; submittedAt keeps the first submission time.
      if (!isCompletedSession("data-diri", existing.data(), uid)) throw new HttpError(409, "Kirim Data Awal terlebih dahulu.");
      tx.delete(draftRef);
      if (isCompletedSession(test, existing.data(), uid)) return { completed: true, alreadySubmitted: true };
      tx.update(target, { ...storedForm(body.answers as PersonalDataForm, accountEmail), biodataSubmittedAt: FieldValue.serverTimestamp() });
      return { completed: true, alreadySubmitted: false };
    }
    if (existing.exists) {
      if (!isCompletedSession(test, existing.data(), uid)) throw new HttpError(409, "Hasil tersimpan perlu diperiksa tim HCGA; jangan mengulang tes.");
      tx.delete(draftRef);
      return { completed: true, alreadySubmitted: true, ...(test === "kraepelin" ? { score: scoreKraepelin((existing.data()!.answers as { values: string[] }[]).map(c => c.values), GRID) } : {}) };
    }
    const profile = candidate.data();
    // Syarat sama dengan guard hub/halaman tes; HEXACO juga menyalin email ke hasil.
    if (!profile || !isProfileComplete(profile) || (test === "hexaco" && typeof profile.email !== "string")) {
      throw new HttpError(409, "Lengkapi data diri (nama, jenis kelamin, pendidikan, tanggal lahir) sebelum mengirim jawaban.");
    }
    const base = { candidateId: uid, submittedAt: FieldValue.serverTimestamp(), hasSubmitted: true, schemaVersion: 2, scoreSource: "server" };
    let result: Record<string, unknown>;
    if (test === "data-diri") {
      result = {
        ...storedForm(body.answers as PersonalDataForm, accountEmail),
        candidateId: uid, hasSubmitted: true, submittedAt: FieldValue.serverTimestamp(), schemaVersion: 1,
      };
    }
    else if (test === "ist") result = { ...base, answers: body.answers, scores: scoreIst(body.answers as IstAnswers).scores };
    else if (test === "kraepelin") result = { ...base, answers: (body.answers as string[][]).map(values => ({ values })), ...scoreKraepelin(body.answers as string[][], GRID) };
    else if (test === "hexaco") result = {
      ...base, responses: body.answers, scores: calculateAll(body.answers as HexacoAnswers), status: "completed",
      email: profile.email, nama: profile.nama, pendidikan: profile.pendidikan, tanggalLahir: profile.tanggalLahir,
    };
    else result = { ...base, answers: body.answers, ...(["disc", "love-language"].includes(test) ? {
      startedAt: draft.data()?.createdAt ?? FieldValue.serverTimestamp(),
      ...(clientStart !== null ? { clientStartedAt: Timestamp.fromMillis(clientStart) } : {}),
    } : {}) };
    tx.create(target, result);
    if (test === "hexaco") tx.update(candidateRef, { hasSubmitted: true, sessionId: uid });
    tx.delete(draftRef);
    return { completed: true, alreadySubmitted: false, ...(test === "kraepelin" ? { score: scoreKraepelin(body.answers as string[][], GRID) } : {}) };
  });
}

export async function saveDraft(db: Firestore, uid: string, test: TestId, body: unknown) {
  if (!isRecord(body) || Object.keys(body).some(k => !["revision", "data", "deviceId"].includes(k)) ||
    !Number.isInteger(body.revision) || Number(body.revision) < 0 || !validDraft(test, body.data) ||
    (body.deviceId !== undefined && !validDeviceId(body.deviceId))) {
    throw new HttpError(400, "Cadangan tidak valid.");
  }
  const deviceId = body.deviceId as string | undefined;
  const ref = progressRef(db, uid, test);
  return db.runTransaction(async tx => {
    // Two reads per backup (Spark quota). Profile completeness is enforced on submit; HEXACO also
    // needs the profile because legacy results use random document IDs.
    const [current, final, candidate] = await Promise.all([
      tx.get(ref), tx.get(db.doc(`${COLLECTIONS[test]}/${uid}`)),
      test === "hexaco" ? tx.get(db.doc(`hexacoCandidates/${uid}`)) : Promise.resolve(null),
    ]);
    const submitted = test === "biodata" ? isCompletedSession(test, final.data(), uid) : final.exists;
    if (submitted || candidate?.data()?.hasSubmitted === true) throw new HttpError(409, isFormTest(test) ? "Formulir ini sudah dikirim. Muat ulang halaman." : "Tes ini sudah dikirim. Muat ulang halaman.");
    const revision = current.data()?.revision ?? 0;
    const payload = JSON.stringify(body.data);
    // A retried backup with an identical payload is safe even if its response was lost.
    if (current.data()?.payload === payload) return { revision };
    // A stale revision from the same browser means an earlier response was lost (weak signal); that
    // browser's copy is the newest, so accept it. Only a different device is a real conflict. Drafts
    // saved before device IDs existed get the same benefit (a lost response is far likelier than two devices).
    const sameDevice = !!deviceId && [deviceId, undefined].includes(current.data()?.deviceId);
    if (revision !== body.revision && !sameDevice) throw new HttpError(409, "Ada progres lain yang lebih baru. Jangan lanjut di dua tab/perangkat; hubungi pengawas sebelum memuat ulang.");
    tx.set(ref, {
      candidateId: uid, test, payload, revision: revision + 1, ...(deviceId ? { deviceId } : {}),
      updatedAt: FieldValue.serverTimestamp(), createdAt: current.data()?.createdAt ?? FieldValue.serverTimestamp(),
    });
    return { revision: revision + 1 };
  });
}
