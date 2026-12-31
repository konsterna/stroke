# ADR 0031: Turbo mode - an Edit menu, and a run that paints less

Status: accepted, 2026-12-31. Issue #65.

## Context

Scratch's Edit menu carries Turbo Mode: hold the run to no
throttle, and the project advances as fast as the machine
allows, redrawing only when a frame is due. A learner whose
activity crawls at the fixed step - thirty steps a second
(ADR 0026) - has no such lever in Stroke today. Two things
make the lever safe here in a way it cannot be in a threaded,
stateful system: the update function is pure, so a run's
states are a fold over its events and nothing else; and the
shell's whole run machinery is one callback, installed once,
which the activity timer calls at the fixed step. Speeding a
run up is therefore a question about that one callback's
calling rate, and about nothing else.

The maintainer settled the two open questions while taking
the work up: the setting is **the session's only** (Scratch's
own behaviour - a page load starts unturboed), and the burst
is bounded by a **frame budget**, not a fixed multiple.

## Decision

- **The seat is Scratch's.** An Edit menu stands in the
  toolbar after File (the bar's order is now Settings, File,
  Edit, as Scratch's is), its button carrying Lucide's pencil
  (ADR 0030's amendment named it for this menu), the word
  Edit, and a caret. The menu holds exactly one item, Turbo
  Mode, marked with a check while it stands on - a menu born
  with one real item, per the standing rule (ADR 0021).
- **The setting is the shell's, and the session's.** The
  model carries the mode as data; picking the item flips it,
  closes the menu, and hands the new standing to the wire,
  which publishes it as `window.strokeTurboMode`. Nothing is
  stored: no local storage key, no project-file field. A
  reload starts unturboed, as Scratch does.
- **The burst lives in the one callback.** The installed
  `window.strokeOnActivityTick` is the timer's only road into
  the shell, and it stays so: unturboed, a call delivers the
  Haskell callback once, exactly as before. Turboed, a call
  delivers it in a burst - again and again until a 25
  millisecond budget, measured on the page's own clock, is
  spent. The timer still calls at the fixed step; the burst
  is what a call now means. No second stepping path exists:
  the update's tick handling is untouched, so each burst call
  is one ordinary tick, delivering the same event the plain
  run delivers at that step.
- **The states are the plain run's states.** Because each
  delivery is the same pure step, a turboed run reaches
  exactly the states the unturboed run reaches, in the same
  order; what is skipped is the painting of the states in
  between, which the browser never presents mid-burst in any
  case. A click still lands between calls, as it lands
  between ticks today.
- **The budget is the throttle.** 25 milliseconds of stepping
  per call, against the timer's 33 millisecond step, leaves
  the page its frame: the run goes as fast as the machine
  allows without taking the painting away. A single step
  longer than the budget degrades the burst to that one step -
  turbo never does worse than the plain rate.

## Consequences

- The harness checks the claim at the boundaries it can see:
  the menu and its check, the published flag, a reloaded page
  standing unturboed; a counting activity outrunning the
  plain rate by a wide margin under turbo; and the drifting
  ball (example 10) reaching the same landmark states under
  turbo as without it. The identity of the two runs' state
  sequences is structural - one callback, one step function -
  and the ADR says so rather than dressing a sampling as a
  proof.
- Turbo is a run control, not a program property: it is
  meaningless outside activity mode, changes no evaluation,
  and the tempo of sound playback is untouched.
- The Edit menu is the seat future editing items take if
  they are ever admitted; it is not a promise of any.
