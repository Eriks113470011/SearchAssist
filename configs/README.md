# Configuration catalog

These existing paths are retained for command and provenance compatibility. All commands run from the repository root; [the benchmark guide](../docs/benchmarks/README.md) pairs runners and verifiers.

| Filename family | Purpose | Runner |
| --- | --- | --- |
| `simulator-smoke.json`, `simulator-profiles.json` | One/all-profile fast directory baseline | `npm run simulate` |
| `simulator-browser-*.json` | Browser smoke, full-profile, or visible demo | `npm run simulate:browser` |
| `simulator-recovery-*.json` | Scheduled interruptions and restoration | `npm run simulate:browser` |
| `simulator-v13-reference.json` | Historical reference reproduction | Consult the historical guide before use |
| `investigation-smoke.json`, `investigation-profiles.json`, `investigation-browser.json` | Historical matched policy/control comparisons | `npm run investigate` or the corresponding browser test wrapper |
| `investigation-broad-*.json` | Broader controlled model, controls, and browser matrices | Investigation runner/browser wrapper |
| `validation-development.json`, `validation-challenges.json` | Historical broad challenge sets | `npm run validate:broad` |
| `validation-constraints*.json`, `investigation-constraints*.json` | V5/V5.1 challenge and directory matrices | Constraint CLI or investigation/browser wrapper |
| `residual-audit-v5-1.json` | V5.1 failure diagnostics | `npm run audit:residuals` |
| `validation-recovery-v5-2-*.json`, `investigation-recovery-v5-2-*.json` | V5.2 separate splits and directory checks | Recovery CLI or investigation/browser wrapper |
| `recovery-audit-v5-2.json` | Original V5.2 residual controls | `npm run audit:recovery` |
| `validation-recovery-v5-3-*.json`, `investigation-recovery-v5-3-*.json` | V5.3 separate splits and directory checks | V5.3 CLI or investigation/browser wrapper |
| `evaluation-plan-v5-3-*.json` | V5.3 declared design/preparation records | Read by preparation/verification; not standalone run configs |

## V5.4 configurations

The final candidate's configs live in [`simulator/v5-4/`](../simulator/v5-4/) so its complete dependency freeze is isolated:

- `development.json`: development cases.
- `evaluation.json`: frozen prospective evaluation replay; requires committed clean tracked source.
- `regression.json`: all 110 reused historical cases.
- `original-residuals.json`: original 32 failure cells with their original keys.
- `directory-model.json`: full controlled-directory model comparison.
- `directory-browser.json`: reduced real-browser directory comparison.

Use `simulator/v5-4/cli.mjs` or `browser-cli.mjs`, not the generic runner, for these configs. `plan.json`, `preparation.json`, and `freeze.json` in that directory are provenance records, not alternatives to a run config.

Do not combine development/evaluation/regression outputs into an apparently independent sample, edit old configs to retune a frozen candidate, or silently update a source freeze. Use the recorded version and retain all output artifacts.
