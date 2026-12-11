---
kod: D-015
tytul: Coach context: missing RIR/RPE counts as RIR 0 in e1RM
status: proponowana
data: 2026-12-11
autor: backend
---

# D-015 — Coach context: missing RIR/RPE counts as RIR 0 in e1RM

## Kontekst
The owner's backup has no RIR/RPE, and context.mjs has to compute e1RM (Epley, r = reps + RIR ≤ 10) for the trainer.

## Decyzja
When a set has no RIR or RPE, context.mjs treats it as RIR 0, so r = reps. Otherwise RIR comes from rir, or from 10−rpe, with the Halperin correction (RIR≥3 → +1). Only working sets at ≥80% of the session's heaviest set count. The convention is labelled in the summary.

## Konsekwencje
The e1RM is conservative (it underestimates sets that were not taken to failure). Once Z9 or the app starts recording RIR, the estimates get more accurate without any code change.
