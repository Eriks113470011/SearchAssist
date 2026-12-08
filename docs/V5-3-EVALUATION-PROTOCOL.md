# V5.3 evaluation preparation — committed before policy implementation

This commit prepares data and an evaluation plan. It implements **no V5.3 policy**, registers no policy version, and changes no V5.2 source, matching engine, A/B/C interface, profile, numeric score/topical threshold, timing model or budget. The diagnostic action interventions in PR #20 are not promoted into production.

## Questions

1. Can recovery distinguish a missing service concept from a candidate that merely shares two words?
2. Can it preserve valid paraphrases without requiring every literal prompt word?
3. Can it avoid redundant title rewrites while retaining title queries that improve rank without adding a new literal goal word?
4. Can it preserve enough budget for useful recovery and submission instead of repeatedly reading the same results?
5. Does any improvement preserve correct abstention, multiple valid answers and efficient clear-result paths?

The motivation is the frozen V5.2 residual audit: 30 partial-match selections before a rank-six result is attended, and two modeled time stops after a redundant title rewrite. That audit conditions controls on failures and does not establish net improvement for a successor policy. These new cases must evaluate tradeoffs across complete matrices.

## Authored fixtures and split boundaries

`simulator/recovery-v5-3-cases.json` contains **36 fixtures representing 33 distinct task intents**: 12 development fixtures and 24 evaluation fixtures. There are six families, each with two development and four evaluation fixtures:

| Family | Risk or control |
| --- | --- |
| Distinguishing concept | Partial two-word matches with targets at ranks 3, 4, 6, 7 and 8 |
| Paraphrase support | Correct descriptions support intent through different wording |
| Title refinement | Useful and redundant title queries with the same literal goal-term coverage |
| Budget workload | Three short/long reading pairs with identical intent and answers |
| Abstention contrast | Missing concepts and explicit availability/eligibility exclusions |
| Clear and multiple valid | Straightforward single results and more than one acceptable answer |

The three workload pairs repeat an intent; both variants stay in the same split. They must not be counted as independent intents. Evaluation includes two complete pairs and development includes one. No exact prompt is shared across splits. The other 30 fixtures have distinct task intents. Existing V5.2 cases, directory tasks and historical sanity fixtures are reused regressions and must not be presented as fresh cases.

Labels and rationales are author-declared. Contract tests verify schema, declared literal contrasts, explicit evidence phrases, engine rank/set geometry and workload pairing. Those tests do not independently establish semantic ground truth. A valid paraphrase is deliberately permitted to omit a literal prompt term. For example, a quiet workspace can be described as silent; waterproof specimen labels can be described as remaining legible after immersion in water.

## Useful title queries are an explicit counterexample

A title query can add no literal goal terms and still improve engine ranking. Three useful-title fixtures have an initially returned title whose full phrase brings the acceptable result from rank nine to rank two. Exact search narrows the set; approximate modes may retain partial matches while improving the target rank. Three redundant-title fixtures instead preserve the full result order. The matching engine is unchanged.

The `title-refinement` checks are **offline engine-geometry probes**, not a scripted action prefix, a required policy action, or a benchmark outcome. Their probe query is a public record title. A future policy must pay to attend a title before using it; it may choose a different valid recovery. It must not read the fixture's probe definition or evaluator labels. Literal goal-term novelty alone cannot serve as a universal test that a query is useful.

## Workload and budget treatment

Each long fixture appends non-discriminating explanatory reading to every short description. IDs, titles, answer sets, record order and task intent are unchanged; padding adds no literal goal term. The source text and lengths are fixed before execution. No timeout, success, or stopping phase is assumed in advance. Do not alter padding after observing outcomes to manufacture a desired failure rate.

Keep the existing 24-action, four-rewrite and 120,000-ms modeled budgets. Retain every budget stop in the denominator and report the attempted final action, any uncharged proposal, and whether useful details were attended before stopping. Any proposed reservation of completion work must still charge real executed reads, decisions, rewrites, clicks and submission. Do not waive costs to turn a failure into success.

## Planned matrix and separate regressions

The three JSON files named `configs/evaluation-plan-v5-3-*.json` are **prospective plans, not configurations accepted by an existing benchmark CLI**. Do not pass them to `validate:recovery`. Executable V5.3 configs and a runner must be added in the implementation milestone; these preparation files remain immutable records of the plan.

The matrix fixes seeds **401–405**, all six existing profiles, A/B/C, original/reversed record order, and the planned policy pair V5.2/V5.3. Each fixture has 180 trials per policy. Reversing records changes rank only where stable-sort ties permit it; it need not change every fixture.

| Split | Fixtures | Trials per policy | Paired comparisons |
| --- | ---: | ---: | ---: |
| Fresh development | 12 | 2,160 | 2,160 |
| Fresh evaluation | 24 | 4,320 | 4,320 |
| Reused challenges: 44 earlier + 30 V5.2 recovery | 74 | 13,320 | 13,320 |

That is 39,600 total trials for both policies across the three split runs. Seeds, record-order variants and workload variants repeat authored material and are not independent participants. Keep split and family denominators separate. The original five-seed directory/sanity matrix and two-seed real-browser directory matrix remain additional, separately reported regressions under their existing assignment, seed and recording rules. Existing original-run fingerprints must continue to reproduce.

## Allowed preparation checks and execution order

1. Commit the suite, plans, protocol, checksum manifest and data-contract tests **before writing V5.3 code**. The preparation checks import no policy and produce no policy-performance results for these new fixtures.
2. Develop a separate candidate using development fixtures, explicit mechanism tests and historical regressions. Record development-driven revisions. Existing V5.2 implementation files and freeze references remain intact; any future additive registration needs exact baseline compatibility checks.
3. Commit the candidate and complete dependency freeze before executing either policy on the new evaluation split. Record the preparation commit SHA in the future runner/manifest. Evaluation records are already visible to the author, so do not claim blindness.
4. Execute the evaluation with the frozen candidate, retain all outcomes and paired transitions, and do not revise the candidate against those evaluation outcomes. Retain every trial's full trace and charged ledger, including successful and failed trials, with source/payload hashes and independent action/cost verification. A subsequent action-changing revision requires a new version and fresh evaluation material. Exact CI/local reproductions are permitted.
5. Run the entire reused regression matrix plus original directory/sanity and browser checks. Report correct selections, wrong selections, answerable skips, correct abstentions, accepted-to-failed regressions, failed-to-accepted recoveries, paid card/detail reads, physical rewrites and corrections, stopping phases and modeled costs. Wrong → skip is not successful retrieval. Report costs on all trials, with any paired successful-trial subset explicitly labeled.

Only the public prompt, starting query, unchanged profile, own prior intentions and paid public observations may reach a policy. `acceptableIds`, `rationale`, `checks`, `intentId`, split labels, probe expectations, workload labels and all manifest metadata are evaluator-only. Record IDs remain opaque and must not become decision inputs. No fixture-specific term dictionary, target rank or answer IDs may be hard-coded into the policy.

This suite was authored by the same agent that investigated V5.2 and may implement V5.3. Engine-geometry checks inspect evaluation records during preparation. It is prospective hand-authored software evaluation, not a blind, independently collected or population-representative sample. It establishes no human effectiveness, trust, comprehension or task time.

## Current validation

Run `npm run check` and `npm test` to validate this preparation commit. The new contract tests execute structural checks and the unchanged search engine only. Existing tests and CI continue to run the already established V5.2 suites; they do not run a policy on this new fixture file. No V5.3 benchmark command or performance result is supplied in this commit.
