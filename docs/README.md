# Documentation index

Start with the [repository README](../README.md) for an overview and quick commands.

## Working guides

| Guide | Contents |
| --- | --- |
| [Architecture and code map](development/ARCHITECTURE.md) | Module responsibilities, data flow, and frozen paths |
| [Setup and troubleshooting](development/SETUP.md) | Static serving, Node/Python, browser dependencies, and local checks |
| [Benchmarks](benchmarks/README.md) | Current commands, benchmark families, artifacts, and interpretation |
| [Study/workspace workflows](workflows/STUDY-WORKSPACE.md) | Recording, restore, assignments, review, comparisons, ratings, and bundles |
| [Study protocol](workflows/EVALUATION.md) | Prepared participant workflow and limitations; not a claim that participant evaluation was conducted |
| [Manual acceptance checks](testing/ACCEPTANCE-v1.0.md) | Synthetic fixture expectations and manual QA |
| [Research foundation](research/RESEARCH.md) | Formative survey and evidence-to-design mapping |
| [Survey aggregates](research/survey-summary.json) | Counts, denominators, source fingerprint, and quality notes |
| [Survey analyzer](research/analyze_survey.py) | Recompute aggregates from a separately retained workbook |
| [Historical benchmarks](benchmarks/history/README.md) | Version-specific policies, protocols, audits, and recorded summaries |
| [Release history](archive/releases/README.md) | Application releases v0.2 through v1.5 |

Code-level entry points also have maps in [simulator/](../simulator/README.md), [configs/](../configs/README.md), and [tests/](../tests/README.md).

## Documents retained at their original paths

These files are included in a frozen source/preparation record or read directly by a runner/verifier. Do not relocate them as an ordinary documentation edit.

| File | Reason |
| --- | --- |
| [V5.4 implementation](V5-4-IMPLEMENTATION.md) | Candidate source freeze |
| [V5.4 protocol](V5-4-PROTOCOL.md) | Preparation and candidate source freezes |
| [V5.3 implementation](V5-3-IMPLEMENTATION.md) | Frozen baseline dependency |
| [V5.3 evaluation protocol](V5-3-EVALUATION-PROTOCOL.md) | Preparation manifest and archive/source verification |
| [V5.2 evaluation protocol](V5-2-EVALUATION-PROTOCOL.md) | Historical report source collection |
| [V5.1 residual audit reference](RESIDUAL-AUDIT-V5-1.json) | Directly loaded by the residual-audit regression test |

Historical guides describe their original milestone and defaults. Use the current [benchmark guide](benchmarks/README.md) for the final V5.4 run sequence.
