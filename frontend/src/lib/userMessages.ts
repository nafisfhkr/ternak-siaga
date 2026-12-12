const USER_MESSAGES: Record<string, string> = {
  BACKEND_UNREACHABLE:
    "Layanan sedang tidak tersedia. Coba lagi beberapa saat.",
  INVALID_CREDENTIALS: "Username atau kata sandi tidak sesuai.",
  INVALID_PIN: "Kode kelompok atau PIN tidak sesuai.",
  UNAUTHORIZED: "Sesi berakhir atau tidak valid. Silakan masuk kembali.",
  FORBIDDEN_ROLE: "Akun ini tidak memiliki akses untuk tindakan tersebut.",
  VALIDATION_ERROR: "Periksa kembali data yang dimasukkan.",
  RATE_LIMITED:
    "Terlalu banyak percobaan. Tunggu sebentar sebelum mencoba lagi.",
  NOT_FOUND: "Data tidak ditemukan atau sudah berubah. Muat ulang halaman.",
  FEATURE_DISABLED: "Fitur ini belum diaktifkan. Hubungi koordinator.",
  ENDPOINT_PENDING: "Fitur ini belum siap digunakan. Coba lagi nanti.",
  INTERNAL_ERROR: "Terjadi kendala pada layanan. Coba lagi beberapa saat.",
  MAGMA_UNAVAILABLE: "Data aktivitas gunung api belum dapat dimuat saat ini.",
  MAGMA_SNAPSHOT_UNAVAILABLE: "Bukti aktivitas gunung api belum tersedia.",
  MAGMA_STALE:
    "Bukti aktivitas sudah kedaluwarsa. Muat ulang data sebelum melanjutkan.",
  MAGMA_MOCK_DISABLED: "Data simulasi tidak dapat dipakai untuk verifikasi ini.",
  MAGMA_HISTORICAL_DISABLED:
    "Data historis tidak dapat dipakai untuk verifikasi kondisi terkini.",
  MAGMA_EVIDENCE_INSUFFICIENT:
    "Bukti aktivitas belum cukup untuk melanjutkan verifikasi.",
  MAGMA_REFRESH_COOLDOWN:
    "Data baru saja diperbarui. Tunggu sebentar sebelum mencoba lagi.",
  REVISION_CONFLICT:
    "Data berubah sejak terakhir dimuat. Muat ulang lalu periksa kembali.",
  ASSESSMENT_STALE:
    "Verifikasi sudah tidak berlaku. Periksa ulang sebelum melanjutkan.",
  PLAN_STALE: "Rencana sudah berubah dan perlu ditinjau ulang.",
  STAGING_CONFLICT: "Laporan berubah sejak terakhir dimuat. Muat ulang antrean.",
  SOLVER_BUSY: "Perhitungan lain sedang berjalan. Coba lagi sebentar.",
  SOLVER_FAILED: "Perhitungan belum berhasil. Periksa data lalu coba lagi.",
};

const GENERIC_MESSAGE =
  "Permintaan belum dapat diproses. Coba lagi, atau hubungi koordinator jika kendala berlanjut.";

export function getUserMessage(code: string): string {
  return Object.prototype.hasOwnProperty.call(USER_MESSAGES, code)
    ? USER_MESSAGES[code]!
    : GENERIC_MESSAGE;
}
