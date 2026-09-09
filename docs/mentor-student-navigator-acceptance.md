# /mentor Student Navigator Acceptance Checklist

## Scope

Validate that `/mentor` now supports a student-centered workflow where:

- the student navigates concepts instead of only retrieving answers
- AI challenges thinking through deeper questions
- asynchronous stakeholder debate artifacts can be generated
- co-writer and navigator work survive refreshes

## Preconditions

- Start the app locally
- Open `/mentor`
- Load a learner or classroom that has classroom context, transcript, and sources when possible

## Acceptance Path 1: Socratic Challenge

1. Open the `Navigator` workspace.
2. Enter a prompt that invites direct explanation.
3. Trigger `Challenge now`.
4. Confirm the response comes back as a deeper question or challenge prompt, not a conventional direct answer.
5. Refresh the page.
6. Confirm the last navigator prompt and Socratic response are restored.

Expected:

- the active interaction stays in navigator mode
- the restored text matches the last saved navigator exchange

## Acceptance Path 2: Async Stakeholder Debate

1. In `Navigator`, fill in a professional scenario.
2. Add a mastery outcome.
3. Add several stakeholder roles.
4. Trigger `Generate async debate + concept map`.
5. Confirm the result includes:
   - role cards with defend/challenge expectations
   - multi-round async debate structure
   - mastery rubric
   - async cadence
6. Refresh the page.
7. Confirm the generated debate artifact is restored.

Expected:

- artifacts are scenario-specific rather than generic placeholders
- role framing is professional and asynchronous, not synchronous classroom debate

## Acceptance Path 3: Concept Relationship Navigation

1. In `Navigator`, inspect the concept relationship map.
2. Confirm nodes include concepts plus contextual entities such as stakeholders, evidence, constraints, or decisions.
3. Use an `Inquiry move` action.
4. Confirm the selected inquiry move is injected back into the navigator prompt flow.
5. Use the `Challenge question` action.
6. Confirm it also pre-fills the navigator prompt.

Expected:

- the map reveals relationships rather than only listing facts
- inquiry moves and challenge question are directly actionable

## Acceptance Path 4: Co-writer Persistence

1. Open `Co-writer`.
2. Generate a markdown draft.
3. Edit the markdown manually.
4. Toggle preview mode.
5. Refresh the page.
6. Confirm all of the following are restored:
   - draft text
   - selected output type
   - student goal
   - preview/edit mode

Expected:

- co-writer work is not lost on refresh

## Acceptance Path 5: Session Boundaries

1. Open one saved mentor session with existing navigator/co-writer work.
2. Switch to another session.
3. Confirm the workspace state changes to the second session’s saved state or clears if none exists.
4. Switch back.
5. Confirm the first session’s saved state returns.

Expected:

- workspace state is scoped to session or learner/classroom target
- state does not bleed across unrelated sessions

## Acceptance Path 6: Knowledge-to-Navigator Hand-off

1. Open `Knowledge` and generate a research answer.
2. Open `Navigator`.
3. Generate navigator artifacts using the current classroom context.
4. Confirm classroom dialogue and knowledge context are reflected in the navigator outputs.

Expected:

- navigator artifacts are grounded in the current class context
- outputs reflect dialogue/evidence/stakeholder tension rather than generic summaries