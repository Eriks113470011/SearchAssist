# V5.4 backend freeze and frontend handoff

Preparation commit: `eb9bd4f4ea44462a3839d7fd42ff4c846c61bd8e`. The fresh cases and protocol were committed before V5.4 implementation. V5.3 source bytes, shared registry, engine, A/B/C, profiles, numeric thresholds, timing, budgets and old freeze files remain unchanged.

V5.4 lives in `simulator/v5-4/`. Its local factory/config accepts V5.3/V5.4 without changing the shared registry. Local model/browser adapters are mechanical copies of the original runners with import/config/policy-factory redirection only. V5.3 action and cost compatibility is tested directly.

The policy retains V5.3 recovery behavior and support paths. It adds a bounded set of property-description rules for waterproof, introductory/beginner, portable, refundable, reusable, quiet, insulated and adjustable. A new paraphrase acceptance requires every missing concept to have a positive paid-description phrase, at least two literal service concepts, and same-clause anchors for the requested object. Titles cannot provide those descriptive anchors. Negated/example/unsupported or wrong-object statements cannot establish the additional proof. All original constraint/description/score gates and paid detail verification remain mandatory. Support records expose the rule, phrase, clause and anchors. This is a finite wording hypothesis, not a general semantic parser or certification of real services. Existing V5.3 identity and three-plus-one support paths are preserved; only new acceptances require the additional proof.

The 48 fresh fixtures are authored and visible to the developer: 24 development and 24 evaluation. They are not blind, independent or human data. Positive, denied, wrong-object, related-without-proof, competing and multiple-valid cases remain separate families. No evaluator property annotations or answer IDs reach the policy.

Use Node 22 or newer. From a clean committed candidate, use new output paths and retain all generated files:

```sh
node simulator/v5-4/cli.mjs --config simulator/v5-4/development.json --output simulation-runs/v54-development-mac-001 && python3 tests/verify-v54.py simulation-runs/v54-development-mac-001
node simulator/v5-4/cli.mjs --config simulator/v5-4/evaluation.json --output simulation-runs/v54-evaluation-mac-001 && python3 tests/verify-v54.py simulation-runs/v54-evaluation-mac-001
node simulator/v5-4/cli.mjs --config simulator/v5-4/regression.json --output simulation-runs/v54-regression-mac-001 && python3 tests/verify-v54.py simulation-runs/v54-regression-mac-001
node simulator/v5-4/cli.mjs --config simulator/v5-4/original-residuals.json --output simulation-runs/v54-original32-mac-001 && python3 tests/verify-v54.py simulation-runs/v54-original32-mac-001
node simulator/v5-4/cli.mjs --kind directory --config simulator/v5-4/directory-model.json --output simulation-runs/v54-directory-mac-001 && python3 tests/verify-investigation-v54.py simulation-runs/v54-directory-mac-001
node simulator/v5-4/browser-cli.mjs simulator/v5-4/directory-browser.json simulation-runs/v54-browser-mac-001 && python3 tests/verify-investigation-v54.py simulation-runs/v54-browser-mac-001
```

Fresh evaluation runs only after the candidate/dependency freeze is committed. Relevant source bytes are checked against Git; tracked changes and unrelated untracked-file presence are recorded separately. Full traces and charged ledgers are retained. Independent Python checks cover complete matrices, outcomes, paired transitions, lexical/paraphrase proof and payload/source hashes. A policy-free Node replay checks public actions, actual original constraint results and every timing charge. The output bound is 128 MB per comparison archive; modeled budgets are unchanged.

The original 32 residual cells use their original random keys/seeds/profiles/conditions/order. They are failure-conditioned historical regressions, not new observations. The two V5.3 paraphrase failures remain in the complete 110-case reused regression matrix. Directory/browser checks use original seeds and assignments separately.

After the first fresh evaluation, retain V5.4 unchanged and report remaining limitations. This concludes the backend milestone and hands off to frontend work. Do not tune V5.4 against evaluation outcomes, introduce another policy version, or merge existing PRs as part of this task.
