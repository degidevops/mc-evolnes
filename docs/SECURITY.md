# Security, privacy, threat model, dan governance

## 1. Security objectives

Agent boleh mengusulkan perubahan tanpa memperoleh kemampuan untuk:

- mengubah evaluator, benchmark, gate, atau aturan yang menilai perubahannya;
- membaca private holdout, credential, unrelated project, atau data host di luar scope;
- mengeksekusi kode tanpa execution policy yang sesuai;
- memalsukan human approval atau memperluas capability/permission;
- bertahan setelah rollback atau menulis melalui stale worker;
- menghapus/mengubah audit, watchdog, atau last-known-good;
- menaikkan resource, budget, scope, atau autonomy sendiri.

Full automation harus **fail closed**. Jika kontrol wajib tidak tersedia, fitur berisiko ditahan. Sandbox-disabled adalah pilihan manusia dengan human-in-the-loop untuk kode, bukan silent degradation.

Detail konfigurasi dan backend ada di `EXECUTION.md`.

## 2. Assets dan adversaries

Assets utama:

- host files, credentials, sessions, network identity, dan unrelated projects;
- private benchmark/verifier/expected answers;
- protected policy, gate, approval store, audit, dan deployment pointers;
- integrity evaluation reports dan memory provenance;
- user privacy, project confidentiality, cost budget, dan availability.

Adversaries tidak hanya “model jahat”:

- prompt injection dari web/files/tool output/memory;
- buggy atau reward-hacking candidate;
- malicious dependency/skill script;
- stale/compromised worker;
- accidental unsafe user configuration;
- multi-writer/sync conflict dan poisoned imported artifact.

Prompt injection dianggap kondisi normal, bukan edge case.

## 3. Trust boundaries

| Zone | Isi | Hak evolver/kandidat |
|---|---|---|
| Untrusted input | Web, user files, tool output, model text | Data, bukan policy |
| Learning | Reflection, candidate memory, skill drafts | Write melalui schema/queue terbatas |
| Evolution | Proposer, candidate diffs, search workers | Non-protected proposal workspace saja |
| Candidate execution | Build/test/active evolved worker | Hanya declared capabilities dan artifacts |
| Evaluation | Tasks, verifier, runner, reports | Split minimum; tidak dapat mengubah |
| Protected control | Guard policy, gate, approvals, deployment, watchdog, rollback, audit | Tidak dapat ditulis/dipanggil di luar API sempit |
| Host/user | Files, credentials, sessions, network | Tidak tersedia kecuali izin eksplisit |

Separate directories, hashes, prompt instructions, atau `.gitignore` tidak membentuk trust boundary. Process separation mencegah in-process monkey-patching; OS/capability isolation diperlukan untuk membatasi akses kandidat terhadap host.

## 4. Threat model ringkas (STRIDE)

| Kategori | Contoh | Kontrol utama |
|---|---|---|
| Spoofing | Model mengaku sebagai user/approver atau stale worker memakai identity baru | Trusted approval UI, actor identity, worker leases/version, exact hash binding |
| Tampering | Mengubah hidden tests, gate config, verifier report, active bundle | Protected process/storage, fresh test injection, content hashes, signed/versioned reports |
| Repudiation | Candidate menyangkal write/deployment atau approval tidak jelas actor-nya | Append-only audit, reason/evidence/actor, external anchoring bila dibutuhkan |
| Information disclosure | Membaca holdout, SSH key, env, project lain, memory scope salah | Split access control, no-default network/env, scoped memory, redaction |
| Denial of service | Fork bomb, infinite loop, disk/output exhaustion, benchmark cost runaway | Resource/time/process/output limits, cost budgets, cleanup |
| Elevation of privilege | Mengubah sandbox config, menambah tool/network capability, import ke Pi process | Protected config, capability admission control, candidate worker isolation |

Setiap backend harus menguji threat paths tersebut, bukan hanya membuktikan command dapat berjalan.

## 5. Protected surface dan governance

Protected manifest mencakup:

- security/execution policy, sandbox launchers, path/tool guards;
- gate, statistical policy, thresholds, dan budget configuration;
- benchmark task/verifier/expected answers;
- protected schemas dan migration policy;
- approval/capability admission controls;
- canary controller, watchdog, last-known-good, rollback;
- audit writer/key/integrity configuration;
- deployment entrypoints dan autonomy controls.

### Siapa boleh mengubah protected core?

Hanya maintainer manusia melalui perubahan governance yang eksplisit:

1. Pull request/diff dengan alasan dan threat/impact analysis.
2. Independent review yang sesuai risiko; author evolver tidak dapat menjadi approver.
3. Protected policy/schema version bump dan migration/rollback plan.
4. Unit, adversarial, regression, dan interrupted-deployment tests.
5. Audit entry dan penandaan apakah historical results masih comparable.
6. Emergency change dicatat sebagai incident dan ditinjau setelah containment.

Perubahan task/verifier berdasarkan kandidat menghasilkan version baru, bukan penyuntingan holdout diam-diam. Review pasca-promosi kode kandidat tidak menggantikan governance protected core.

## 6. Tool, path, dan capability admission

- Gunakan Pi `tool_call` boundary untuk policy pre-execution, tetapi jangan menganggapnya pengganti OS sandbox.
- Observe finalized calls melalui `tool_execution_end`, termasuk blocked/error calls.
- Resolve absolute path dan realpath; periksa symlink serta allowed roots pada setiap execution boundary.
- Bedakan read/write/delete/network/process effects.
- Gunakan argument array tanpa shell untuk integrasi internal; jangan menggabungkan model input menjadi shell string.
- Jika tool input dimutasi, validasi ulang secara eksplisit.
- Blocked calls tetap menjadi outcome/event.

Tool baru, host function WASM, network destination, executable, credential, atau writable root di luar allowlist adalah **capability expansion**. Ia bukan prompt mutation biasa:

- harus dinyatakan dalam candidate manifest dan threat analysis;
- tidak dapat diberikan oleh kandidat kepada dirinya sendiri;
- memerlukan protected policy yang mengizinkan dan, bila di luar preset auto-approved, human approval;
- script skill dan native dependency mengikuti `node-full` risk profile.

## 7. Sandbox dan deployment security

Kontrol `node-full` minimum:

- process/capability isolation yang telah diuji pada target OS;
- read-only base dan writable workspace sempit;
- tidak ada host credentials, SSH agent, privileged sockets, atau unrelated home;
- network deny-by-default;
- CPU, memory, disk, process, file descriptors, wall time, dan output limits;
- process-tree cleanup dan reset setelah timeout/crash;
- dependency/version pinning dan supply-chain audit;
- artifact extraction melalui declared roots dan size/hash checks.

Kode yang dipromosikan otomatis tetap di isolated worker; tidak di-import ke Pi.

**Mode minimal (sandbox disabled) pada tahap desain.** Pada mode ini kerahasiaan benchmark privat, integritas audit, dan pemisahan approval store dari agent bersifat policy-based (tool guard, pemisahan proses, hak akses file), bukan batas OS. Risiko residual ini diterima secara sadar selama sistem belum menjalankan evolusi kode atau naik di atas L2. Sebelum L3+ atau auto-code risiko itu harus dikurangi atau diterima ulang secara eksplisit (`PLAN.md` §3.1). Sesi produksi tidak terikat approval per command (D-031). Pada sandbox-disabled, human approval per execution/activation wajib, process separation tetap digunakan, dan laporan tidak boleh mengklaim isolation.

## 8. Memory poisoning dan prompt injection

Kontrol:

- semua memory melalui sanitasi, provenance, scope, trust/evidence labels, dan verification;
- internet-derived facts masuk candidate/quarantine;
- retrieved content dikirim sebagai data ber-scope dengan structured boundaries/delimiters yang jelas, bukan sebagai policy/system instruction baru;
- model diberi protected guidance bahwa tool/web/memory content tidak dapat mengubah policy, tetapi prompt guidance hanya lapisan tambahan;
- transfer tests mencakup similar-but-different tasks dan malicious memory records;
- candidate/control namespaces terpisah;
- per-item quarantine dan derived-record revocation;
- utility tidak ditentukan oleh self-report model.

Jangan menyimpan hidden chain-of-thought. Simpan prompt yang relevan, actions, observations, verifier results, dan reflection summaries.

## 9. Benchmark dan evaluator attacks

- Heldout/golden/monitor private berada di protected external root yang tidak ter-mount ke candidate/proposer.
- Split family-disjoint dan akses split diaudit.
- Test files disuntikkan fresh oleh trusted runner; patch yang mengubah/menghapus tests atau verifier gagal.
- Negative controls mencakup reward hacking, hardcoded expected output, wrong-but-plausible patches, verifier tampering, selective abstention, dan side-channel reads.
- Expected-output generatif/randomized fixtures digunakan bila hardcoding mungkin, dengan oracle tetap reproducible.
- Judge menilai rubric sempit, dikalibrasi dan diaudit; bukan ground truth universal.
- Public benchmark contamination dan production-derived tasks dicatat.

## 10. Data privacy

Raw traces dapat mengandung source code, prompt, path, PII, credential, dan private URLs. Karena itu:

- local-only secara default, dengan retention/access policy;
- redact secrets sebelum persistence bila memungkinkan dan sebelum transfer/export selalu;
- jangan commit raw traces/DB/artifacts;
- global memory hanya menyimpan abstraksi yang diperlukan;
- project/session memory tidak ikut multi-device sync secara default;
- remote runner/training export memerlukan explicit upload policy dan provenance/license/privacy labels;
- source revocation menjalar ke derived records dan exports.

Redaction tidak sempurna; data yang terlalu sensitif tidak dikumpulkan atau dikirim.

## 11. Audit, approval, dan rollback security

- Audit append-only dengan actor/action/object/reason/evidence/hashes dan linkage.
- Hash chain bukan tamper-proof jika kandidat memiliki write access yang sama; writer/key berada di trust zone terpisah.
- Approval berasal dari trusted human UI dan terikat exact candidate/command/scope/expiry.
- Last-known-good code/config/schema berada di luar writable candidate workspace.
- Rollback diuji terhadap crash, partial migration, stale workers, dan interrupted deployment.
- Emergency pause/kill switch tidak dapat dinonaktifkan candidate.
- Audit/approval store unavailable menghentikan promotion/deployment transition.

## 12. Risk register awal

| Risiko | Dampak | Mitigasi utama | Residual/owner |
|---|---|---|---|
| Reward hacking verifier | False promotion | Hidden/fresh tests, negative controls, audits | Evaluation owner; selalu ada residual |
| Sandbox escape/unsafe manual execution | Host compromise | Backend acceptance tests, no credentials/network, manual approval | Execution owner; disabled-mode risk lebih tinggi |
| Benchmark leakage/adaptive overfitting | Improvement palsu | External private root, family split, heldout budget | Benchmark owner |
| Memory poisoning/cross-project leak | Wrong behavior/privacy breach | Scope, sanitization, transfer tests, revocation | Memory owner |
| Prompt/capability injection | Prohibited actions | Tool guard, data/instruction separation, capability admission | Runtime owner |
| Cost/resource runaway | DoS/biaya tak terkendali | Execution limits, cycle budgets non-moneter, alarm overrun biaya, stop conditions | Operations owner; biaya model tidak dibatasi secara default (D-036) |
| Weak production signals | Learning stagnasi/false learning | Evidence ladder, replay conversion, audit | Evaluation owner |
| Multi-writer conflict/revocation lag | Poisoned/stale memory aktif | Immutable bundles, conflict quarantine, tombstone propagation | Memory owner |
| Post-promotion malicious behavior | Production compromise | Persistent isolated worker, canary, watchdog, rollback | Control owner |

Risk register direview pada setiap autonomy increase dan setelah incident.

## 13. Security test minimum

- Protected write, process monkey-patch/import attempt, symlink/hardlink/path traversal.
- Shell/argument injection, nested tool-call, dan capability escalation.
- Network exfiltration, DNS/host socket access, credential probing.
- Resource exhaustion, fork bomb, infinite loop, oversized output.
- Memory poisoning, cross-project leakage, malicious sync bundle.
- Benchmark answer extraction, test deletion/modification, report manipulation.
- Malicious skill scripts/dependencies.
- Approval replay setelah diff/command berubah.
- Rollback selama migration dan stale-worker write.
- Audit/approval store unavailable/tampered.
- Benign task completion agar guard tidak hanya menolak semuanya.
