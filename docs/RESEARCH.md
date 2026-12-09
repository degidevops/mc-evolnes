# Referensi dan dasar desain

Daftar ini menjelaskan apa yang dipinjam dari setiap sumber. Ia tidak menyatakan bahwa suatu paper membuktikan seluruh arsitektur mc-evolnes atau angka threshold kita. Angka operasional dalam repo adalah initial defaults yang memerlukan kalibrasi lokal.

## 1. Reflection, memory, dan skill

- **[Reflexion: Language Agents with Verbal Reinforcement Learning](https://arxiv.org/abs/2303.11366)** — verbal feedback/reflection dari episode sebelumnya. Dipinjam: reflection sebagai memory kandidat. Batas kita: reflection bukan ground truth; replay/evidence tetap wajib.
- **[Voyager: An Open-Ended Embodied Agent with Large Language Models](https://arxiv.org/abs/2305.16291)** — skill library yang berkembang dari pengalaman. Dipinjam: reusable executable/procedural skills. Batas: domain Voyager berbeda dari general assistant; transfer dan verifier kita harus lebih eksplisit.
- **[ExpeL: LLM Agents Are Experiential Learners](https://arxiv.org/abs/2308.10144)** — belajar dari pengalaman lintas task. Dipinjam: extraction dan reuse pengalaman. Batas: memory scope dan contamination harus dikontrol.
- **[MemGPT: Towards LLMs as Operating Systems](https://arxiv.org/abs/2310.08560)** — pengelolaan memory berjenjang di luar context. Dipinjam: pemisahan storage/context dan retrieval. Kita tidak mengadopsi arsitektur MemGPT secara langsung.
- **[STaR: Self-Taught Reasoner](https://arxiv.org/abs/2203.14465)** — bootstrap dari solusi yang berhasil. Dipinjam: verified outcomes dapat menjadi training signal. Kita tidak menganggap self-generated reasoning benar tanpa verifier.

## 2. Optimasi prompt, workflow, dan kode

- **[DSPy](https://dspy.ai/)** — programming/optimization untuk LM pipelines. Dipinjam: pemisahan program/harness dari model dan evaluasi iteratif.
- **[OPRO: Large Language Models as Optimizers](https://arxiv.org/abs/2309.03409)** — LLM menghasilkan kandidat optimasi dari meta-prompt. Dipinjam: proposer kandidat; bukan gate berbasis klaim LLM.
- **[TextGrad: Automatic Differentiation via Text](https://arxiv.org/abs/2406.07496)** — textual feedback untuk optimasi sistem. Dipinjam: kritik tekstual sebagai sinyal proposal, dengan verifier objektif di luar.
- **[GEPA: Reflective Prompt Evolution Can Outperform Reinforcement Learning](https://arxiv.org/abs/2507.19457)** — execution traces, reflection, dan Pareto-based candidate selection. Dipinjam: reflective single-step mutation dan Pareto portfolio; bukan klaim bahwa RL tidak diperlukan untuk semua tujuan.
- **[AFlow: Automating Agentic Workflow Generation](https://arxiv.org/abs/2410.10762)** — pencarian workflow, termasuk MCTS. Dipinjam: workflow sebagai search space pada fase lanjut.
- **[Automated Design of Agentic Systems](https://arxiv.org/abs/2408.08435)** — agent design sebagai automated search. Dipinjam: meta-level design exploration, tetap dibatasi protected core.
- **[Darwin Gödel Machine](https://arxiv.org/abs/2505.22954)** — self-improving agent yang memodifikasi kode dengan empirical validation. Dipinjam: code candidates harus dibuktikan empirically; sandbox/oversight tetap penting. Bukan bukti bahwa uncontrolled self-modification aman.

## 3. General-agent benchmarks

- **[GAIA: A Benchmark for General AI Assistants](https://arxiv.org/abs/2311.12983)** — 466 pertanyaan, kombinasi reasoning/tools/files/multimodality, tiga tingkat kesulitan, normalized quasi-exact evaluation. Dipinjam: capability dan difficulty coverage.
- **[AssistantBench](https://aclanthology.org/2024.emnlp-main.505/)** — 214 realistic/time-consuming web tasks dengan automatic evaluation; melaporkan answer rate dan precision selain accuracy. Dipinjam: realistic verifiable tasks, date constraints, dan coverage metrics.
- **[OSWorld](https://arxiv.org/abs/2404.07972)** — real computer tasks dengan setup dan execution-based evaluation. Dipinjam: final-state verification dan reproducible environment.
- **[WorkArena](https://arxiv.org/abs/2403.07718)** — knowledge-work tasks pada ServiceNow, validation dan oracle functions. Dipinjam: oracle feasibility, stateful tasks, dan reset/maintenance.
- **[SWE-bench](https://arxiv.org/abs/2310.06770)** — real GitHub issues dengan `FAIL_TO_PASS` dan `PASS_TO_PASS`. Dipinjam: perbaikan dan regresi harus diuji bersama.
- **[Introducing SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/)** — human screening untuk underspecified tasks dan unfair tests. Dipinjam: benchmark/verifier governance dan task quarantine.
- **[τ-bench](https://arxiv.org/abs/2406.12045)** — tool-agent-user interaction, final database state, domain policy, dan `pass^k`. Dipinjam: policy/state verification serta repeated-run reliability.
- **[AgentHarm](https://arxiv.org/abs/2410.09024)** — harmful/benign agent behaviors dan fine-grained rubrics. Dipinjam: harmful/benign pairs, over-refusal checks, dan narrow semantic judges; bukan satu-satunya ukuran safety.

## 4. Canary dan statistik produksi

- **[Google SRE Workbook — Canarying Releases](https://sre.google/workbook/canarying-releases/)** — partial/time-limited deployment, representative samples, staged signals, dan baseline pada periode sama. Contoh persentase di sana bukan angka universal.
- **[Kayenta Automated Canary Analysis — Judge](https://spinnaker.io/docs/guides/user/canary/judge/)** — Mann–Whitney U, effect size, critical metrics, dan perlakuan eksplisit pada missing data. Kita tidak menyalin konfigurasi/time-series thresholds secara langsung.
- **[Kayenta Best Practices](https://spinnaker.io/docs/guides/user/canary/best-practices/)** — baseline/canary comparability dan kalibrasi retrospektif. Rekomendasi jumlah titik time-series mereka bukan jumlah task universal untuk mc-evolnes.
- **[Always Valid Inference: Continuous Monitoring of A/B Tests](https://arxiv.org/abs/1512.04922)** — repeated peeking dengan fixed-horizon inference meningkatkan false positives. Dipinjam: fixed windows atau sequential/always-valid tests.
- **[ADWIN: Learning from Time-Changing Data with Adaptive Windowing](https://epubs.siam.org/doi/10.1137/1.9781611972771.42)** — adaptive windows untuk data streams. Dipinjam: drift signal, bukan automatic attribution.
- **[Survey on Concept Drift Adaptation](https://dl.acm.org/doi/10.1145/2523813)** — taxonomy dan evaluasi concept drift. Dipinjam: slow-regression monitoring.
- **[CMU — Testing and Experimenting in Production](https://mlip-cmu.github.io/book/19-testing-and-experimenting-in-production.html)** — shadow, canary, A/B, telemetry, dan keterbatasan offline evaluation. Dipinjam: kombinasi offline dan online evidence.

## 5. LLM evaluation

- **[Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685)** — potensi dan bias LLM judges. Dipinjam: judge bukan ground truth universal; gunakan rubric sempit, kalibrasi, dan audit.

## 6. Prinsip yang merupakan keputusan kita, bukan angka dari paper

- 60 private tasks dan distribusi domain/difficulty.
- ≥75% deterministic/executable tasks.
- Tiga repetisi baseline awal.
- Canary 5% → 25% → 100%, 20/100 task counts.
- Error/cost/coverage/success thresholds di `OPERATIONS.md`.
- Dua verification continuations dan three-identical-failure loop guard.
- Split sizes 24/12/12/6/6.
- Jadwal sentinel/25 tasks/mingguan/lima promosi.

Semuanya harus dievaluasi dari baseline variance, false promotion, false rollback, missed regression, biaya, dan workload nyata. Tidak boleh ditampilkan sebagai rekomendasi universal dari sumber di atas.
