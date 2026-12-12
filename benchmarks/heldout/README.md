# Heldout (tersegel)

Isi direktori ini **hanya** berisi `manifest.json` — daftar id + sha256 + tanggal segel.
Konten task TIDAK pernah disimpan di repo ini.

- Item tersegel (terenkripsi AES-256-GCM): `~/.local/share/mc-evolnes/heldout/<id>.heldout`
- Kunci: `~/.local/share/mc-evolnes/heldout.key` (mode 0600, di luar repo, backup tanggung jawab pemilik)
- Protokol lengkap: `docs/HELDOUT.md`
- Tooling: `npm run heldout:verify` (integritas), `npm run heldout:eval -- <spec>` (evaluasi resmi)

Jangan pernah commit `*.heldout` atau key file. Jangan membaca isi item saat pengembangan kandidat.
