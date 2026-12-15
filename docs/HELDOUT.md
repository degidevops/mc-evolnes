# HELDOUT — Protokol heldout tersegel (draft, Fase 3)

Dokumen ini mendefinisikan bagaimana heldout dibuat, disegel, diverifikasi, dan
dipakai — dan apa yang **dilarang**. Heldout adalah satu-satunya split yang
boleh membuka jalan ke promosi (lihat `src/gate/gate.ts`). Heldout adalah
aset paling sensitif repo ini setelah approvals.

## 1. Prinsip

1. **Sekali pakai per kandidat.** Hasil heldout tidak boleh dipakai untuk
   mengiterasi kandidat. Kandidat yang dievaluasi ke heldout adalah kandidat
   yang dianggap final.
2. **Tersegel di luar repo.** Repo hanya memuat `benchmarks/heldout/manifest.json`
   (id + sha256 + tanggal segel). Isi item berada di luar repo
   (default `~/.local/share/mc-evolnes/heldout/<id>.heldout`, enkripsi
   AES-256-GCM). Kunci di `~/.local/share/mc-evolnes/heldout.key` (0600),
   TIDAK di repo. Kehilangan kunci = item tidak bisa dibuka = harus buat item baru.
3. **Integrity, bukan janji.** `heldout:verify` me-dekripsi seluruh item dan
   mencocokkan hash. Evaluasi resmi (`heldout:eval`) GAGAL TOTAL (exit 2)
   bila verifikasi gagal — tidak ada degradasi ke "coba saja dulu".
4. **Terisolasi dari pengembangan.** Tidak seorang pun (termasuk agen)
   membuka isi item saat mengembangkan kandidat. Satu-satunya pembaca sah
   adalah `heldout-eval` pada saat evaluasi resmi.
5. **Jujur soal kekuatan.** n kecil (7 item saat penulisan: 2 + 5) ⇒
   McNemar hanya mendeteksi efek besar. Heldout adalah *screening*, bukan
   bukti final. n harus tumbuh; lihat §6.

## 2. Item yang ada saat ini (2026-12-12)

| id | tipe | catatan |
|---|---|---|
| `heldout-bugfix-window` | bugfix sintetis (off-by-one boundary) | private-synthetic; dibuat 2026-12-12 |
| `heldout-bugfix-csv` | bugfix sintetis (CSV parser tanpa quoted fields) | private-synthetic; dibuat 2026-12-12 |
| `heldout-bugfix-async` | bugfix sintetis (async concurrency: urutan hasil) | private-synthetic; dibuat 2026-12-12 |
| `heldout-bugfix-lru` | bugfix sintetis (state: LRU recency di get) | private-synthetic; dibuat 2026-12-12 |
| `heldout-bugfix-env` | bugfix sintetis (error-handling: parser .env menelan error) | private-synthetic; dibuat 2026-12-12 |
| `heldout-bugfix-distribute` | bugfix sintetis (numeric: pembagian integer, sisa hilang) | private-synthetic; dibuat 2026-12-12 |
| `heldout-bugfix-paginate` | bugfix sintetis (off-by-one: page 1-based) | private-synthetic; dibuat 2026-12-12 |

Ketujuhnya dibuat segar (mutation-style) saat dokumen ini ditulis; tidak pernah
dibaca lagi setelah disegel. Pembuat item (model/agen yang sama dengan yang
mengerjakan repo ini) mengetahuinya — keterbatasan ini dicatat di manifest dan
DICATAT SEBAGAI KELEMAHAN: heldout v1 ini membatasi overfit terhadap
tugas-tugas spesifik ini, bukan bukti umum. Jangan pakai hasil v1 untuk
klaim promosi tanpa menambah item independen (Track B, §6).

## 2a. Pemakaian pertama (2026-12-15)

`heldout:eval` pertama dijalankan 2026-12-15 untuk kandidat `verify-before-finish-v1` (append-system-prompt delta), 1 run/item/arm, report `var/evidence/heldout-eval-verify-before-finish-v1-2026-12-15T07-07-12-651Z.json`: **7/7 pass baseline, 7/7 pass candidate, 0 discordant, McNemar p=1**. Heldout v1 (sintetis, dibuat model yang sama) TERBUKTI jenuh untuk model ini — tidak dapat membedakan kandidat prompt kecil. Heldout v1 kini KONSUMSI untuk kandidat ini (one-shot); kandidat lain tidak boleh memakai v1 lagi — item baru (Track B §6) wajib dibuat untuk evaluasi berikutnya. Hasil ini BUKAN bukti korektifitas kandidat maupun alasan promosi; gate tetap menolak (improvement=0).

Bug terkait (diperbaiki sebelum run): `runReplayTask` sejak Fase 2 mensyaratkan `expectedOutcome.artifact` bahkan di mode agent — `heldout:eval` tidak pernah bisa berjalan sebelum fix ini (crash sebelum satu pun run).

## 3. Menambah item baru

1. Buat direktori task (format sama dengan `benchmarks/examples/*`):
   `task.json` (split: `"heldout"`, `domain: "coding"`, verifier — untuk
   bugfix gunakan kind `command`, mis. `argv: ["node", "--test", "test/"]`),
   fixtures, test suite.
2. Item HARUS: self-contained, deterministic, offline, fail-to-pass (test
   gagal di versi buggy, lulus setelah perbaikan yang benar).
3. Verifikasi manual di direktori SEMENTARA (bukan di repo): buggy gagal, fixed lulus.
4. Segel: `npm run heldout:seal -- --src <dir> --id <id> [--notes "..."]`
   — menambah entri ke `benchmarks/heldout/manifest.json`. JANGAN commit
   direktori sumber setelah disegel.
5. Commit manifest.json. Item `.heldout` JANGAN PERNAH di-commit.
6. Hapus direktori sumber (staging). Jangan baca ulang isinya.

## 4. Verifikasi integritas

```bash
npm run heldout:verify   # hash manifest + dekripsi penuh; exit 2 jika gagal
npm run heldout:list     # daftar id + hash, BUKAN isi
```

## 5. Evaluasi resmi (saat Gate membutuhkannya)

```bash
npm run heldout:eval -- <candidate-spec.json> \
  [--candidate-record <candidate.json> --candidate-parent <parent-spec.json>] \
  [--runs 1] [--model <id>]
```

Prasyarat otomatis: verifikasi penuh (§4) harus lulus, ditambah manifest
tidak kosong. Untuk tiap item: decrypt → jalankan kandidat vs baseline
(mode `agent`, `append-system-prompt` = render kandidat) → hitung McNemar
per item (pairing per item) → tulis laporan `split: "heldout"` ke
`var/evidence/heldout-eval-*.json`. Isi item tidak pernah dicetak.

Laporan heldout adalah **input** untuk Gate (`npm run gate`); bukan keputusan
promosi itu sendiri. Approval aktivasi tetap wajib terpisah (belum diimplementasikan).

## 6. Track B — heldout temporal (rencana)

Item-item di atas bersifat sintetis. Untuk heldout yang lebih kuat:
tambang commit/bugfix NYATA yang terjadi SETELAH tanggal segel manifest
(pola SWE-rebench/Nebius: time-split, decontaminated). Tiap item baru
ditambahkan dengan prosedur §3. JANGAN memakai riwayat repo yang sudah
dipelajari model — hanya perubahan SETELAH segel yang layak jadi heldout.

## 7. Aturan keras (dilarang)

- Membuka/membaca isi item di luar `heldout:verify` / `heldout:eval`.
- Menjalankan `heldout:eval` "untuk coba-coba" — itu menghabiskan one-shot.
- Memakai hasil heldout untuk memilih prompt, temperature, atau kandidat.
- Menaruh `.heldout` atau key di repo, atau di places yang disinkronkan.
- Menyebut hasil v1 (n kecil, sintetis) sebagai "terbukti lebih baik".

## 8. Pemulihan bencana

- Kehilangan key → item hilang selamanya (hash di manifest tidak bisa
  mengembalikan plaintext). Buat item pengganti; catat di DECISIONS.md.
- Manifest korup → git history punya versi terakhir yang baik; verifikasi ulang.
- Item bocor (seseorang membuka/menyebar isi) → SEMUA hasil heldout sejak
  kejadian batal; item baru harus dibuat; catat insiden di DECISIONS.md.
