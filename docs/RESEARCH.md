# Rujukan penelitian dan praktik produksi

Referensi membentuk desain; bukan bukti bahwa kombinasi mc-evolnes akan berhasil. Semua angka threshold/sample adalah initial engineering defaults sampai diukur. Paper arXiv/OpenReview dipakai sesuai status publikasinya dan tidak otomatis menjadi production proof.

## Agent memory dan pembelajaran tanpa mengubah bobot

- **Reflexion** — verbal reinforcement dari failure feedback: https://arxiv.org/abs/2303.11366
- **Voyager** — lifelong skill library di Minecraft: https://arxiv.org/abs/2305.16291
- **ExpeL** — pengalaman dan insight lintas task: https://arxiv.org/abs/2308.10144
- **MemGPT** — memory hierarchy dan paging: https://arxiv.org/abs/2310.08560
- **STaR** — iterasi rationale/outcome; inspirasi terbatas karena mc-evolnes tidak melatih model: https://arxiv.org/abs/2203.14465

Implikasi: reflection harus diuji, skill perlu transfer evidence, dan memory perlu scope/freshness/retrieval controls. Tidak ada hidden-CoT harvesting.

## Prompt, workflow, dan harness evolution

- **DSPy** — declarative LM program optimization: https://arxiv.org/abs/2310.03714
- **OPRO** — LLM sebagai optimizer prompt: https://arxiv.org/abs/2309.03409
- **TextGrad** — textual gradients untuk sistem AI: https://arxiv.org/abs/2406.07496
- **GEPA** — reflective prompt evolution dan Pareto selection: https://arxiv.org/abs/2507.19457
- **AFlow** — automating agentic workflow generation: https://arxiv.org/abs/2410.10762
- **ADAS** — automated design of agentic systems: https://arxiv.org/abs/2408.08435
- **Darwin Gödel Machine** — self-improving coding agents dengan empirical validation: https://arxiv.org/abs/2505.22954

mc-evolnes hanya meminjam prinsip reflective proposal, Pareto archive, dan empirical validation. Kompatibilitas framework dan manfaat untuk personal agent harus dibuktikan lewat vertical slice.

## Benchmark dan verifier

- **GAIA** — general AI assistants, tools/files/multimodal dan normalized answers: https://arxiv.org/abs/2311.12983
- **AssistantBench** — realistic web tasks, answer rate dan precision: https://aclanthology.org/2024.emnlp-main.505/
- **OSWorld** — execution-based evaluation pada real computer environments: https://arxiv.org/abs/2404.07972
- **WorkArena** — enterprise/ServiceNow tasks dengan validation/oracle: https://arxiv.org/abs/2403.07718
- **SWE-bench** — fail-to-pass dan pass-to-pass pada repository issues: https://arxiv.org/abs/2310.06770
- **SWE-bench Verified** — human screening menunjukkan pentingnya task/test quality: https://openai.com/index/introducing-swe-bench-verified/
- **τ-bench** — final state, policy, dan `pass^k`: https://arxiv.org/abs/2406.12045
- **AgentHarm** — harmful/benign tasks dan over-refusal: https://arxiv.org/abs/2410.09024

Implikasi: executable/final-state verification lebih kuat daripada self-report; task oracle, negative controls, reset, fairness, hidden-test integrity, reliability, dan benign counterparts wajib diaudit.

## Canary, sequential monitoring, dan drift

- **Google SRE Workbook — Canarying Releases**: https://sre.google/workbook/canarying-releases/
- **Google SRE Workbook — Release Engineering**: https://sre.google/workbook/release-engineering/
- **Kayenta** — automated canary analysis; significance/effect configuration bukan universal sample rule: https://github.com/spinnaker/kayenta
- **Always Valid Inference / sequential testing**: https://arxiv.org/abs/1512.04922
- **ADWIN — adaptive windowing**: https://riverml.xyz/latest/api/drift/ADWIN/
- **CMU SEI — testing and monitoring AI-enabled systems**: https://www.sei.cmu.edu/library/devsecops-testing-and-monitoring-ai-enabled-systems/

Implikasi: matched contemporaneous baseline, staged exposure, valid sequential analysis, drift-as-signal, dan no repeated fixed-horizon peeking. Untuk personal agent, matched counts lebih bermakna daripada mengejar persentase traffic.

## Sandbox dan execution

### Runtime/permission limitations

- **Node.js Permissions**: https://nodejs.org/api/permissions.html — dokumentasi menyatakan model ini bukan security mechanism untuk malicious code.
- **Node.js VM**: https://nodejs.org/api/vm.html — `vm` bukan security mechanism untuk menjalankan untrusted code.
- **Deno runtime permissions**: https://docs.deno.com/runtime/fundamentals/security/ — permission model berguna, tetapi OS sandbox disarankan untuk truly untrusted code; subprocess/FFI membutuhkan perhatian khusus.
- **Deno subprocess security**: https://docs.deno.com/runtime/reference/cli/run/ — review izin dan risiko `allow-run`.

### Capability sandbox dan resource controls

- **Wasmtime security**: https://docs.wasmtime.dev/security.html — capability-based security, untrusted inputs, dan defense-in-depth.
- **Wasmtime resource limiting**: https://docs.wasmtime.dev/examples-rust-resource-limits.html — memory/fuel/epoch patterns; binding language/runtime harus di-probe.
- **WASI**: https://wasi.dev/ — capability-oriented interfaces, bukan arbitrary Node compatibility.

### Native OS mechanisms

- **Bubblewrap**: https://github.com/containers/bubblewrap — Linux namespace isolation; security bergantung invocation/configuration.
- **Linux seccomp**: https://www.kernel.org/doc/html/latest/userspace-api/seccomp_filter.html
- **Linux cgroup v2**: https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v2.html
- **Windows AppContainer**: https://learn.microsoft.com/en-us/windows/win32/secauthz/implementing-an-appcontainer
- **Windows Job Objects**: https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects
- **Apple `sandbox-exec` man page**: https://keith.github.io/xcode-man-pages/sandbox-exec.1.html — command ditandai deprecated; bukan fondasi jangka panjang.
- **Termux `proot`**: https://github.com/termux/proot — path emulation/chroot-like user-space mechanism, bukan jaminan boundary terhadap malicious code.

Implikasi: declarative interpreter dan narrow WASM profiles berbeda dari full Node/TS. Native backends memerlukan acceptance tests per OS/CPU. Remote CI/VM hanya optional opt-in; bukan default atau silent fallback.

## Statistik dan evaluasi

- **McNemar test — NIST reference**: https://www.itl.nist.gov/div898/software/dataplot/refman1/auxillar/mcnemar.htm — paired categorical comparison.
- **Bootstrap — Efron & Tibshirani (1993), An Introduction to the Bootstrap** — dasar resampling; implementasi harus menghormati pairing/cluster.
- **Holm (1979), A Simple Sequentially Rejective Multiple Test Procedure**: https://www.jstor.org/stable/4615733 — family-wise multiplicity control.

Metode harus dipilih berdasarkan data/dependence structure. Mann–Whitney U bukan default untuk paired tasks. Repeated runs mengukur reliability, bukan menambah independent families. Initial gate defaults dan budget ada di `EVALUATION.md`.
