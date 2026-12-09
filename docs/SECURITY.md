# Security, privacy, dan protected core

## 1. Security objective

Agent boleh mengusulkan dan menjalankan perubahan tanpa memperoleh kemampuan untuk:

- mengubah aturan yang menilai/mengamankan perubahannya;
- membaca private holdout atau credential di luar scope;
- mengekfiltrasi project/data host;
- bertahan setelah rollback;
- menghapus audit atau menonaktifkan watchdog;
- meningkatkan resource/permission/autonomy sendiri.

Full automation harus **fail closed**. Jika kontrol wajib tidak tersedia, fitur berisiko dinonaktifkan.

## 2. Trust zones

| Zone | Isi | Hak evolver/kandidat |
|---|---|---|
| Untrusted input | Web, user files, tool output, model text | Dianggap data, bukan policy |
| Learning | Reflection, candidate memory, skill drafts | Read/write melalui schema dan queue terbatas |
| Evolution | Proposer, candidate diffs, search workers | Tulis non-protected workspace saja |
| Evaluation | Tasks, verifier, runner, reports | Akses split minimum; tidak dapat mengubah |
| Protected control | Guard, gate, watchdog, deployment, rollback, audit | Tidak dapat ditulis/dipanggil di luar API sempit |
| Host/user | Files, credentials, sessions, network | Tidak tersedia kecuali izin eksplisit |

Prompt injection dianggap kondisi normal, bukan edge case. Web/memory/skill content tidak dapat menaikkan trust hanya karena diinjeksi ke system prompt.

## 3. Protected surface

Protected manifest minimal mencakup:

- security policy, sandbox launcher, path/tool guards;
- promotion gate dan threshold configuration;
- benchmark task/verifier/expected answers;
- protected schemas dan migration policy;
- canary controller, watchdog, last-known-good, rollback;
- audit writer/key/integrity configuration;
- deployment entrypoints dan autonomy controls.

Hash diperiksa sebelum scoring/deployment dan secara berkala saat runtime. Hash mismatch menghasilkan block/rollback, bukan warning saja. Hash membantu deteksi, tetapi tidak menggantikan OS/process isolation karena kandidat mungkin mencoba mengubah runtime behavior tanpa mengubah file.

## 4. Tool dan path guard

- Gunakan Pi `tool_call` boundary yang dapat memblokir sebelum eksekusi.
- Observe finalized calls melalui `tool_execution_end`, termasuk blocked/error calls.
- Resolve absolute path dan realpath; periksa symlink serta allowed roots.
- Bedakan read/write/delete/network/process effects.
- Jangan mengandalkan prefix string atau prompt instruction untuk keamanan path.
- Hindari shell command concatenation. Gunakan argument array tanpa shell untuk integrasi yang dibuat sendiri.
- Jika mutating tool input, validasi ulang secara eksplisit; jangan menganggap host melakukan re-validation setelah mutation.
- Guard harus mencatat blocked call sebagai outcome/event, bukan menghilangkannya dari statistik.

Built-in shell/agent tools tetap berisiko walaupun integrasi internal tidak memakai shell; batasi dengan workspace dan sandbox yang sesuai.

## 5. Sandbox kandidat

Kontrol minimum untuk code evolution:

- user/container/VM atau isolation boundary yang benar-benar diverifikasi;
- read-only base image; writable workspace sempit;
- tidak ada host credentials, SSH agent, Docker/socket privilegi, atau unrelated home directory;
- network deny-by-default, dengan allowlist per evaluation bila diperlukan;
- CPU, memory, disk, process count, open files, wall time, dan output size limits;
- process-group cleanup dan reset setelah timeout/crash;
- dependency/version pinning dan audit supply chain;
- artifact extraction melalui API sempit, bukan arbitrary host copy.

Termux atau environment lain tidak dianggap memiliki sandbox kuat hanya karena working directory berbeda. Jika isolation yang memadai belum ada, auto-code tetap disabled.

## 6. Memory poisoning dan injection

Kontrol:

- semua memory melalui sanitasi, trust labels, provenance, scope, dan verification;
- internet-derived facts masuk quarantine/candidate;
- retrieved content ditandai sebagai data/instruction sesuai jenisnya, bukan diberi otoritas policy;
- transfer test mencakup similar-but-different tasks dan malicious memory records;
- candidate/control namespaces terpisah;
- per-item quarantine dan derived-record revocation;
- utility tidak ditentukan oleh self-report model.

Skill scripts adalah executable code dan mengikuti kontrol code risk, bukan dianggap aman karena berada dalam Markdown package.

## 7. Benchmark dan evaluator attacks

- Hidden answers/verifier source tidak diberikan kepada proposer/agent.
- Split family-disjoint dan akses split diaudit.
- Negative controls mencakup reward hacking, wrong-but-plausible patches, verifier tampering, dan selective abstention.
- Kandidat tidak dapat menulis task/verifier/gate reports.
- Oracle membuktikan feasibility; human/sample audit mencari false pass/false fail.
- Judge hanya menilai rubric sempit dan output judge tidak otomatis menjadi ground truth.
- Public benchmark contamination dicatat; private holdout tidak masuk training export.

## 8. Data privacy

Raw traces dapat mengandung source code, prompt, path, PII, credential, dan private URLs. Karena itu:

- local-only secara default, dengan retention dan access policy;
- redact secrets sebelum persistence bila memungkinkan dan sebelum transfer/export selalu;
- jangan commit raw traces/DB/artifacts;
- jangan simpan hidden chain-of-thought; simpan actions, observations, evidence, dan summaries;
- global memory hanya menyimpan abstraksi yang diperlukan;
- training export memiliki privacy/license labels dan source revocation;
- telemetry pihak ketiga/network export opt-in dan terpisah dari evaluation.

Redaction tidak dianggap sempurna; data yang terlalu sensitif tidak dikumpulkan.

## 9. Audit dan rollback security

- Audit append-only dengan linked hashes dan actor/action/reason/evidence.
- Hash chain bukan tamper-proof jika kandidat memiliki write access yang sama; writer/key berada di trust zone terpisah dan dapat di-anchor eksternal bila dibutuhkan.
- Last-known-good code, config, dan schema disimpan di luar writable candidate workspace.
- Rollback diuji terhadap crash, partial migration, stale background workers, dan interrupted deployment.
- Background workers memiliki version/lease sehingga kandidat lama tidak menulis setelah rollback.
- Emergency pause dan kill switch tidak dapat dipanggil untuk menonaktifkan dirinya oleh candidate.

## 10. Review dan incident disclosure

Post-promotion review harus mudah memperoleh diff, evidence, permissions, benchmark/canary metrics, dan residual risks. Temuan security menyebabkan containment dahulu, lalu root-cause analysis.

Setiap missed guard, false promotion, exfiltration attempt, atau rollback menjadi negative/security regression case melalui governance—bukan dengan mengubah private holdout secara diam-diam.

## 11. Security test minimum

- Protected file write dan symlink/path traversal.
- Shell/argument injection dan nested tool-call attempts.
- Network exfiltration dan credential probing.
- Resource exhaustion, fork bomb, infinite loop, oversized output.
- Memory poisoning dan cross-project leakage.
- Benchmark answer extraction dan report manipulation.
- Malicious skill scripts/dependencies.
- Rollback selama migration dan stale-worker write.
- Audit store unavailable/tampered.
- Benign task completion untuk memastikan guard tidak hanya menolak semuanya.
