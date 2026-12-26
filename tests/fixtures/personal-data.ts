import { prefillFromProfile, type PersonalDataForm } from "../../lib/assessment/personal-data";

const year = new Date().getFullYear();

// Data Awal minimal yang lolos submit: hanya field wajib tahap 1 yang diisi.
export function completeForm(email = "uji@example.com"): PersonalDataForm {
  const form = prefillFromProfile({ nama: "Calon Uji", jenisKelamin: "Perempuan", tanggalLahir: `${year - 28}-03-04` }, email);
  form.identitas.tempatLahir = "Jakarta";
  form.identitas.alamatTetap.alamat = "Jl. Merdeka No. 1";
  form.identitas.alamatDomisili.alamat = "Jl. Sudirman No. 2";
  form.identitas.agama = "Islam";
  form.intern.gajiDiharapkan = 5_000_000;
  form.identitas.noHandphone = "0812-3456-7890";
  form.identitas.noKtp = "3171234567890001";
  form.pernyataan = { ...form.pernyataan, setujuKebenaranData: true, setujuPemrosesanData: true };
  return form;
}

// Biodata Lengkap minimal: kandidat belum menikah dan belum pernah bekerja.
export function fullForm(email?: string): PersonalDataForm {
  const form = completeForm(email);
  const tidak = () => ({ ya: false, keterangan: "" });
  form.identitas.statusPerkawinan = "bujangan";
  form.identitas.kontakDarurat = { ...form.identitas.kontakDarurat, namaLengkap: "Ibu Uji", hubunganKeluarga: "Ibu", noHandphone: "+6281234567890" };
  form.keluarga = {
    ...form.keluarga,
    ibuKandung: { ...form.keluarga.ibuKandung, namaLengkap: "Ibu Uji", alamat: { alamat: "Jl. Merdeka No. 1", kodePos: "" } },
    keluarga: [{ nama: "Ayah Uji", hubungan: "ayah", umur: null, pekerjaanPendidikan: "Pensiunan" }],
    masihMendapatBantuan: { ya: false, dariSiapa: "", bentukDanJumlah: "" },
    tanggunganLain: tidak(), pernahMeninggalkanKeluarga: tidak(), statusRumah: "rumah_orang_tua",
  };
  form.pendidikan.formal = [{ tingkat: "SLTA", namaSekolahLokasi: "SMA Uji, Jakarta", tahun: "2012-2015", gelar: "", bidangStudi: "IPA", yangMembiayai: "" }];
  form.pendidikan.palingPuas = "Lulus";
  form.pendidikan.palingTidakPuas = "Tidak ada";
  form.pekerjaan.belumPernahBekerja = true;
  form.referensi = [{ nama: "Guru Uji", jabatan: "Guru", alamat: "0812" }];
  form.minat = {
    jabatanDituju: "Staf", alasanJabatan: "Minat", pengetahuanJabatan: "Cukup",
    lingkunganDisukai: { pilihan: ["kantor"], alasan: "Nyaman" }, lingkunganTidakDisukai: { pilihan: [], alasan: "Tidak ada" },
    citaCita: "Manajer", sulitMengambilKeputusan: "Tidak ada",
  };
  form.sosial = { ...form.sosial, hobi: "Membaca", waktuLuang: "Olahraga", pernahKeLuarNegeri: tidak(), kekuatan: "Teliti", kelemahan: "Pemalu" };
  form.intern = { ...form.intern, tanggalMulaiKerja: "2027-01-04", bersediaDiLuarKota: { ya: true, keterangan: "" }, pernahMelamarDiGroup: tidak() };
  form.lainLain = { ...form.lainLain, pernahSakitKeras: tidak(), kesehatanKeluargaBaik: { ya: true, keterangan: "" }, reputasi: "Baik" };
  return form;
}
