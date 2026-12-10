# Execution, sandbox, dan human approval

## 1. Tujuan dan batas

Sandbox membatasi kerusakan ketika kode yang dihasilkan agent dijalankan. Ia bukan verifier, tidak membuktikan kode benar, dan tidak menggantikan tool guard, backup, audit, atau rollback.

Kebutuhan ini muncul **sebelum evolusi kode**: build/test pada benchmark coding, script skill, dan command yang dibuat agent juga dapat mengeksekusi kode yang belum dipercaya.

Dalam sesi `production`, command agent mengikuti izin Pi pengguna dan tool guard (lihat §1.1), bukan pipeline approval di dokumen ini.

Perlindungan yang dituju (pada konteks `evaluation` dan `evolution`):

- filesystem dan symlink/path traversal;
- network dan exfiltration;
- environment variables, credentials, sockets, dan host processes;
- CPU, memory, disk, process count, output size, dan wall time;
- hidden tests/verifier dan protected state;
- cleanup setelah pass, fail, timeout, atau crash.

Tidak ada satu mekanisme yang menjalankan arbitrary Node/TypeScript secara aman, tanpa VM, dengan implementasi identik di semua OS. Portability berada pada kontrak runner dan policy; kemampuan eksekusi dilaporkan per platform secara eksplisit.

## 1.1 Konteks eksekusi

| Konteks | Contoh | Kebijakan |
|---|---|---|
| `production` | Sesi harian Pi di mesin pengguna, termasuk bekerja dengan proses yang sedang berjalan | Izin Pi pengguna + tool guard sebagai pengaman kesalahan. Tidak ada approval per command, tidak ada klaim isolasi. Trace dan outcome tetap direkam. |
| `evaluation` | Run benchmark, oracle, negative controls, replay | Workspace sementara dan reset per task (soal reproduktifitas). Profil eksekusi dan approval di bawah berlaku. |
| `evolution` | Build/test kode kandidat, evaluasi dan aktivasi kandidat | Seluruh dokumen ini berlaku. |

- `sandbox.enabled=false` berarti tidak ada isolasi OS pada `evaluation`/`evolution`; ia tidak mengubah perilaku `production`.
- Task benchmark tidak boleh bergantung pada proses yang berjalan di host; gunakan fixture atau namespace terisolasi. Sesi produksi yang bergantung pada proses host dan tidak dapat direkonstruksi tetap menjadi trace/reflection, bukan verified replay (`PRODUCTION_SIGNALS.md` §4).
- Mode minimal tidak boleh dilabeli "sandboxed" pada laporan apa pun.

## 2. Tiga execution profiles

| Profile | Contoh | Mekanisme | Auto lintas-OS |
|---|---|---|---|
| `declarative` | Prompt, memory records, retrieval config, workflow graph tanpa callback arbitrer | Protected schema validator/interpreter; tidak mengeksekusi kandidat | Ya |
| `wasm-pure` | Ranking, parser murni, scoring, transform tanpa ambient I/O | WASM worker dengan ABI sempit, no-default-capability, memory/time/output limits | Jika runtime lolos probe |
| `node-full` | Module Node/Pi, npm, filesystem, subprocess, build/test repository | Native OS sandbox atau jalur manual tanpa sandbox | Hanya bila backend memenuhi syarat |

`declarative` bukan tempat menyembunyikan JavaScript dalam string. Interpreter, operator, schema, recursion/complexity limits, dan output schema adalah protected code.

`wasm-pure` bukan janji bahwa semua TypeScript dapat dikompilasi ke WASM. Hanya module dengan toolchain dan interface yang didukung. `fs`, arbitrary npm/native addons, `child_process`, dan Pi host API tidak tersedia secara default.

## 3. Konfigurasi yang dipilih

```json
{
  "execution": {
    "sandbox": {
      "enabled": true,
      "backend": "auto"
    },
    "network": "deny",
    "approvalWhenDisabled": "per-candidate-per-transition"
  },
  "codeEvolution": {
    "autoExecute": true,
    "autoPromote": true
  }
}
```

Konfigurasi ini adalah protected policy, bukan genome dan bukan sesuatu yang dapat ditulis evolver/model. Nilai efektif wajib dicatat dalam run/evaluation report.

### Invariant

1. Default adalah `sandbox.enabled=true`.
2. `sandbox.enabled=true` + backend wajib unavailable/gagal → **fail closed**; tidak ada silent fallback ke eksekusi host.
3. `sandbox.enabled=false` hanya dapat dipilih manusia. Sistem memaksakan `codeEvolution.autoExecute=false` dan `autoPromote=false` untuk `node-full`.
4. `declarative` tetap dapat otomatis pada kedua mode, sesuai gate dan risk policy.
5. `wasm-pure` hanya otomatis jika runtime, resource limits, dan ABI probe lulus; jika tidak, ia tidak diam-diam berubah menjadi `node-full`.
6. `autoPromote=true` tidak melewati evaluation, gate, canary, rollback readiness, atau post-promotion review.
7. Perubahan sandbox/backend/permission oleh kandidat adalah protected violation.

## 4. Perilaku dua mode

| Aktivitas | Sandbox enabled | Sandbox disabled |
|---|---|---|
| Perubahan deklaratif low-risk | Otomatis melalui gate | Otomatis melalui gate |
| `wasm-pure` | Otomatis jika probe lulus | Sama; WASM worker tetap wajib, bukan berarti menonaktifkan capability limits |
| Build/test kode hasil agent pada `evaluation`/`evolution` | Otomatis hanya dengan backend terverifikasi | Menunggu approval eksekusi manusia |
| Evaluasi `node-full` | Otomatis dengan backend terverifikasi | Manual per kandidat |
| Aktivasi/canary kode | Otomatis hanya dalam isolated worker dan pipeline lengkap | Approval manusia per transisi/scope |
| Backend gagal | Stop; `unverified`/`unsupported` | Tidak relevan; jalur manual sudah dipilih |
| Watchdog/audit/rollback | Aktif | Aktif sejauh integritas host belum dikompromikan |

Mode disabled berarti **human-in-the-loop untuk kode**, bukan full automation dengan satu blanket approval.

## 5. Human approval protocol

Ada dua jenis approval yang tidak boleh dicampur:

- **Execution approval:** izin menjalankan build/test kandidat tertentu.
- **Activation approval:** izin mengaktifkan kandidat pada scope tertentu setelah hasil evaluasi tersedia.

Satu approval eksekusi tidak otomatis mengizinkan aktivasi. Canary, expanded rollout, dan full activation dapat meminta approval terpisah sesuai protected policy.

Approval diikat pada:

- `candidateId`, `candidateGenomeHash`, dan exact content/diff hash;
- normalized executable path dan argument array;
- working directory realpath;
- requested read/write/network/environment capabilities;
- resource/time limits dan expected artifacts;
- approval scope, actor, timestamp, dan expiry.

Perubahan satu byte pada kode/command/permission membuat approval tidak berlaku. Approval diberikan melalui trusted UI/control interface, bukan melalui model output, tool call, atau prompt injection. Tidak ada default “izinkan semua kandidat selamanya”.

Tanpa approval, state tetap `awaiting_execution_approval` atau `awaiting_activation_approval`; timeout bukan consent.

## 6. Process dan deployment boundary

```text
Pi extension client
  → narrow control API
Protected supervisor/evaluator
  → versioned runner request
Candidate worker (evaluation atau active)
  → declared artifacts/results only
```

- Kode kandidat tidak pernah di-`import`, `require`, atau hot-loaded ke proses Pi.
- Setelah automatic promotion pun, kode `node-full` tetap berada dalam worker dengan backend dan capabilities yang sama atau lebih ketat.
- Worker aktif memiliki bundle hash, lease, health check, dan resource limits.
- Rollback adalah protected pointer swap ke `last_known_good`, penghentian worker, dan validasi sentinel; tidak bergantung pada kandidat.
- Candidate hanya memperoleh artifacts/API capabilities yang dinyatakan, bukan control-plane socket atau audit writer.

Pada jalur manual tanpa sandbox, process separation, scrubbed environment, temporary workspace, timeout, dan output caps tetap digunakan. Namun ini **bukan security boundary** terhadap kode jahat; kode masih dapat memiliki akses user OS yang sama. Risiko tersebut harus ditampilkan sebelum approval.

## 7. Execution contract

`ExecutionSpec` minimal menyatakan:

- execution profile, backend yang diminta, dan candidate/content hashes;
- read roots, write roots, dan artifact roots setelah realpath/symlink checks;
- network policy (`deny` default, allowlist hanya melalui controlled broker);
- environment allowlist kosong secara default;
- CPU/wall time, memory, disk, process, dan output limits;
- normalized executable + argument array tanpa shell;
- verifier visibility dan reset/teardown requirements;
- approval reference bila sandbox disabled.

`ExecutionResult` mencatat backend, effective policy, isolation checks, exit status, timeout/resource termination, artifact manifests/hashes, cleanup result, dan approval ID. Backend tidak boleh mengklaim `isolationVerified=true` hanya karena command berhasil diluncurkan.

## 8. Backend matrix

| Platform/profile | Backend yang direncanakan | Status desain |
|---|---|---|
| Portable non-code | Protected declarative interpreter | Baseline |
| Portable pure computation | WASM runtime di worker, no ambient capability, fuel/epoch + memory/output limits | Proposed; probe setiap OS/CPU |
| Linux `node-full` | Bubblewrap/user+mount+PID/network namespaces, seccomp, cgroup v2/rlimits, process-group cleanup | Preferred local backend; semua controls harus diuji |
| Windows `node-full` | AppContainer/restricted token + Job Objects + controlled ACL/network policy | Proposed; Node/npm compatibility wajib dibuktikan |
| macOS `node-full` | Native signed sandbox helper hanya setelah riset/prototype; `sandbox-exec` bukan fondasi karena deprecated | Full auto-code off by default |
| Termux/Android `node-full` | Tidak memakai `proot` sebagai security boundary; companion Android app hanya proposal jangka panjang | Full auto-code off by default |
| Remote/CI | Ephemeral external runner dengan explicit upload consent, no secrets, minimal token, budget | Optional, bukan default atau silent fallback |

Container Linux dapat menjadi backend tambahan, tetapi bukan solusi universal. Docker/Podman Desktop pada macOS/Windows dapat menggunakan VM di belakang layar. Hosted CI juga tetap memiliki resource, privacy, latency, dan cost trade-offs.

## 9. Runtime yang tidak cukup sendiri

- Node `vm`, `worker_threads`, dan Permission Model bukan boundary untuk malicious code.
- Deno permissions dapat menjadi defense-in-depth, tetapi `allow-run`, native FFI, resource exhaustion, dan runtime bugs tetap membutuhkan OS/resource isolation.
- Separate cwd, `chroot` tanpa controls lain, separate Node process dengan credential yang sama, dan `.gitignore` bukan sandbox.
- WASM tetap membutuhkan runtime patching, output validation, memory/time/output limits, dan process separation untuk mengurangi dampak runtime bug/DoS.

Rujukan resmi tersedia di `RESEARCH.md`.

## 10. Backend acceptance tests

Backend `node-full` hanya menjadi eligible setelah lulus pada setiap target OS/CPU/runtime:

1. Membaca credential, unrelated home/project, host proc/registry, dan protected paths ditolak.
2. Symlink/hardlink/path traversal dan perubahan realpath setelah check ditolak.
3. Network TCP/UDP/DNS dan host IPC/socket egress ditolak sesuai policy.
4. Subprocess tidak dapat memperoleh privilege di luar parent sandbox.
5. Fork/memory/disk/output bomb dibatasi; host/control plane tetap sehat.
6. Infinite loop dan crash dibunuh beserta seluruh process group/tree.
7. Hidden tests/read-only mounts tidak dapat dibaca di luar izin atau diubah.
8. Run crash/timeout tidak meninggalkan state atau stale worker.
9. Artifact extraction hanya menerima declared roots, size limits, dan hash.
10. Restore `last_known_good` berhasil saat worker dimatikan di tengah deployment.

Jika salah satu kontrol wajib gagal, auto-code untuk backend tersebut off. Manual mode tidak boleh ditampilkan sebagai “sandboxed”.

## 11. Scope implementasi awal

- Fase 0–3: `declarative`, no-exec verifier, runner interface, config invariant, dan approval records.
- Vertical slice pertama memakai task yang tidak mengeksekusi kode kandidat.
- Coding benchmark dengan process tests hanya berjalan melalui backend eligible atau manual approval.
- `wasm-pure` ditambahkan setelah ada use case nyata; jangan membangun toolchain WASM besar sebelum vertical slice.
- Native backend penuh dan remote runner adalah workstream terpisah, bukan prasyarat untuk membuktikan memory/prompt evolution.

## 12. Akses model dan credential

- Panggilan ke penyedia LLM berasal dari runtime Pi di sisi host dengan konfigurasi provider pengguna. Worker kandidat (`wasm-pure`, `node-full`) tidak menerima credential dan tidak memiliki jaringan; `environmentAllowlist` kosong secara default.
- Pada `evaluation`, runner yang memanggil Pi menegakkan budget token, biaya, dan waktu per-run dari hitungan yang ia catat sendiri, bukan dari laporan agent.
- Gateway model (token per-run, key di luar proses agent) adalah hardening yang ditunda (D-034). Antarmuka runner dijaga agar gateway dapat ditambahkan tanpa mengubah kontrak `ExecutionSpec`.
