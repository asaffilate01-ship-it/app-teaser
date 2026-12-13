# P10: Reproducible win-estimate evaluation

CricLume currently uses a deterministic heuristic, not a trained/calibrated probability model. This harness evaluates the existing model at one fixed checkpoint: a conventional 20-over chase after exactly 60 legal balls, ten-wicket limit, no revised target, no super over, no pairs, no result yet. Each pseudonymous match appears once. Only definitive batting wins/losses qualify; ties, abandoned games and nonconventional rules are excluded by the data reviewer before preparing the input.

Run the offline synthetic smoke dataset with:

```sh
node --experimental-strip-types verification/evaluate-win-model.mjs verification/fixtures/win-model.synthetic.json
```

The input schema is criclume.t20-chase-halfway.v1. A row has exactly matchKey (32-character lower-case hexadecimal pseudonym, not an original ID), runs, wickets, target and battingWon. The file has schema, datasetKind (synthetic or reviewed-aggregate) and rows. No personal identifiers, raw footage, filenames or unrestricted records may enter this tool. It rejects extra fields, duplicates and invalid counters rather than silently discarding them.

The report gives Brier score, natural-log loss, the 50% no-information baseline, calibration-bin counts, mean estimates and observed win rates. Empty bins remain null. It emits aggregate results only. Synthetic outcomes are invented solely for arithmetic tests. They cannot establish accuracy. The 200-row threshold is a basic review trigger, not a statistical certification threshold.

Before evaluation on genuine records, independently approve usage/licensing, exact checkpoint extraction, completed-outcome definitions, exclusions, pseudonymisation, sample representativeness and a held-out season/competition. Record all excluded matches and methodology, compare against suitable baselines and report uncertainty by competition. A self-declared reviewed dataset is not proof of provenance. The tool always reports certified=false. Do not tune on the held-out set, deploy a new model, use this for officiating or claim calibrated betting odds. No external dataset or provider was used for this change.
