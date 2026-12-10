## Summary

Jelaskan perubahan utama dan alasan perubahan.

## Scope

Sebutkan modul, branch sumber, dan owner file terkait.

## Changes

- Perubahan pertama
- Perubahan kedua

## API Contract Impact

- [ ] Tidak mengubah kontrak API.
- [ ] Perubahan kontrak (termasuk additive) telah disetujui gatekeeper dan dikoordinasikan dengan owner terdampak; dokumen, DTO, TS types, fixture, migration, serta contract tests sudah sinkron.

Jelaskan dampak kontrak atau tulis `Tidak ada`:

## Testing

| Command | PASS / FAIL / NOT RUN | Hasil dan alasan |
|---|---|---|
| `python -m pytest -v` |  |  |
| `python -m ruff check backend/` |  |  |
| `alembic upgrade head` (DB test kosong) |  |  |
| `npm run typecheck` |  |  |
| `npm run build` |  |  |

Isi hanya pemeriksaan yang relevan; jangan mengklaim PASS tanpa menjalankannya.

## Security & Competition Compliance

- [ ] Tidak ada secret, credential, atau payload terbatas di perubahan ini.
- [ ] Local/CI menggunakan MOCK; tidak ada request MAGMA tanpa izin.
- [ ] Tidak mengakses endpoint upstream yang belum terdokumentasi.
- [ ] Teks/status resmi PVMBG dan atribusinya tetap utuh bila terkait.
- [ ] Perubahan mengikuti `AGENTS.md` dan ownership.

## Dependencies

Daftar dependency baru, versi, sumber, lisensi, dan alasan; atau tulis `Tidak ada`.

## Remaining Issues

Tuliskan blocker, keterbatasan, atau tulis `Tidak ada`.

## Reviewer

Sebutkan reviewer yang relevan dengan scope perubahan dan owner yang terdampak.
