# Same agreement, different evidence

Two pairs of raters agree on eight of ten items. In one batch they share four positive labels. In the other they share zero. Can an agent retrieve the right batch, report the difference, and give a reviewer a portable record of its search?

This [Knolo challenge](https://github.com/HiveForensics-AI/knolo-core/issues/294) Lane 3 example builds three short reference cards from synthetic binary ratings. It uses the published Knolo Box, MCP and CLI packages locally. No credentials, registry publication, remote model, transcripts or personal data are needed. OpenAI Codex produced and tested the example. The source, fixture and generated pack are offered under [Apache-2.0](LICENSE).

## Reproduce

Use Node.js 24 and npm. Install from the lockfile once. The test runs offline after installation.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

The test computes exact fractions, exports a V5 image under a temporary home, verifies the byte pin, mounts a local copy and asks the stdio server for each batch by name. It checks each top hit against the independently tested score and runs receipt export with caller redaction. Both the new and saved receipts must verify and yield citations for the same image. Receipt IDs and timestamps may differ between runs. The search result roots must agree. A final negative control replaces the balanced result root with the skewed one. Both verification and citation must reject the changed record.

## What a reviewer can check

Each position in [pairs.json](pairs.json) identifies the same item for both raters, before any adjudication. The cells count label pairs in the order 00, 01, 10, 11. Unequal input lengths, missing values and nonbinary labels stop the calculation.

| Search | Cells | Observed | Expected | Unweighted Cohen’s κ | Verification | Citation |
| --- | --- | --- | --- | --- | --- | --- |
| balanced | 4, 1, 1, 4 | 4/5 | 1/2 | 3/5 | [verify](evidence/balanced.verify.json) | [cite](evidence/balanced.cite.json) |
| skewed | 8, 1, 1, 0 | 4/5 | 41/50 | −1/9 | [verify](evidence/skewed.verify.json) | [cite](evidence/skewed.cite.json) |
| constant | 10, 0, 0, 0 | 1 | 1 | undefined | [verify](evidence/constant.verify.json) | [cite](evidence/constant.cite.json) |

The expected rate is the sum of the two products of matching marginal proportions. In the skewed batch this gives 0.9 × 0.9 + 0.1 × 0.1 = 0.82, higher than the observed 0.8. Dividing the difference by 1 − 0.82 gives −1/9. The constant batch has a zero denominator. See the [metric definition](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.cohen_kappa_score.html) and [hand-calculated checks](tests.mjs).

A receipt establishes which search ran against which image. The scoring tests separately check arithmetic. Neither check establishes the quality of the labels or whether the same item was paired correctly in a real dataset. Keep the source records separate from any public pack. Caller redaction leaves the search terms visible.

## Inspect a single saved result

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/skewed.receipt.json --pack evidence/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/skewed.receipt.json --pack evidence/skills.v5
```

[Image](evidence/skills.v5) · [Pin](evidence/pin.json) · [Policy](evidence/policy.json)

- SHA-256 `37fa712dcb834d92450eb1449048e0bb8441fd5b5a33e9582cb6bc1771bfd95e`
- State root `sha256-f5555f3d608c3a19c5aa651ea0f4214560c80219febff5123128bc80391e25fb`
