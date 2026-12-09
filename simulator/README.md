# Simulator code map

For runnable commands and outcome definitions use [the benchmark guide](../docs/benchmarks/README.md). For module-level flow use [the architecture guide](../docs/development/ARCHITECTURE.md).

## Entry points

| Entry point | Purpose |
| --- | --- |
| `cli.mjs` | Generic fast model simulation (`npm run simulate`) |
| `browser-cli.mjs` | Generic browser simulation (`npm run simulate:browser`) |
| `investigate-cli.mjs` | Matched directory policy/control investigations |
| `validation-cli.mjs` | Historical broad V3/V4 challenges |
| `constraint-cli.mjs` | V5/V5.1 constraint validation |
| `residual-cli.mjs` | Frozen V5.1 residual audit |
| `recovery-cli.mjs` | V5.2 recovery comparison |
| `recovery-audit-cli.mjs` | V5.2 residual diagnostics |
| `recovery-v5-3-cli.mjs` | V5.3 comparison |
| `v5-4/cli.mjs` | Final V5.3/V5.4 challenge comparison; `--kind directory` selects its directory wrapper |
| `v5-4/browser-cli.mjs` | Final V5.3/V5.4 directory browser comparison |

## Main groups

- **Policies:** `policy.mjs` is the shared factory; `policy-v*.mjs` preserves each historical version. V5.4 uses its own factory and evidence rules in `v5-4/`.
- **Observation/action adapters:** `model-adapter.mjs` projects the guided interface over the actual engine; `browser-adapter.mjs` uses real DOM controls. Policies only receive public observations and acquired text.
- **Execution:** `runner.mjs` and `browser-runner.mjs` handle trial/session execution. `random.mjs`, `timing.mjs`, and configs supply seeded draws, operator costs, and bounds.
- **Support/recovery:** `text.mjs`, `relevance.mjs`, `recovery*.mjs`, and `constraints*.mjs` implement text evidence, recovery proposals, and bounded qualification checks.
- **Comparison/evaluation:** `validation*.mjs`, `constraint-validation.mjs`, and `investigate.mjs` enumerate cases and classify terminal choices; acceptable-answer IDs stay outside policy inputs.
- **Audits:** `residual-*.mjs` and `recovery-audit*.mjs` reproduce historical failure cells and diagnostic controls, not new policies.
- **Artifacts:** `artifacts.mjs`, `report.mjs`, and the `*-report.mjs` modules write bounded report/CSV/JSON outputs and source manifests.
- **Reference material:** case JSON, preparation manifests, freeze files, and `tests/fixtures/` preserve versioned reproducibility.

## Why historical files remain beside the shared runners

Frozen source records enumerate exact paths and bytes, and relative imports/verifiers rely on those locations. The cleanup organizes documentation and navigation while retaining runtime paths. Do not relocate or regenerate freezes to make an old archive pass against new code. [Preservation details](../docs/development/ARCHITECTURE.md#frozen-paths-and-repository-organization).

The isolated `browser-challenges/` harness compares historical V4/V5.1 authored fixtures through real frontend controls against matched model execution. See [commands and scope](../docs/benchmarks/README.md#real-frontend-challenge-validation-v4--v51).
