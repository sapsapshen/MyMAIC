# nudge-pacing

Skill: decide the *when* and *how long* of a nudge, as opposed to the *what*
(which is the node/topic choice, handled by the caller).

Rules:
1. Timing gate — a nudge is only useful when the learner is not mid-task.
   Focused learners should be left alone.
2. Length cap — one sentence. If it needs two, the second one is a new nudge.
3. Frequency cap — the same nudge kind may not repeat within 30 minutes; the
   caller enforces the cooldown, but do not write text that assumes repetition
   ("as I said before").
4. Tone — a peer who noticed something, not a coach who is disappointed.

This skill is part of the evolution surface: the loop may extend it by one rule
per round, and snapshots every accepted version under evolve/agents/study-companion/snapshots/.
