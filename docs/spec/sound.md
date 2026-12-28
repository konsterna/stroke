# Sound

Part of the [Stroke design specification](../SPEC.md) - the
Sound section of "Two layers", filed here as its own
document.

A sound is a value (ADR 0020). It is built from a note - a
pitch and a length in beats - and a rest, a length of
silence, and composed two ways: in sequence, where the
second sound starts when the first ends (a melody), and
together, where both sounds start at once (a chord). Each
composition also has a chain block - one container whose
rows fold from the top into the nested two-operand form, so
a melody or a chord of any length is one outline rather
than a nesting of containers (ADR 0023). A
sound is also transposed: every pitch shifted by a number
of semitones, starts and lengths untouched. A pitch is a
MIDI note number - 60 is middle C, each whole number one
semitone - and a length is a number of beats; every number
is an exact rational, kept as written. A pitch can also be
chosen by name - a note name and an octave, with the pitch
block - which is the same number in named clothing: the
name is presentation, and the value stays the number. A
note whose length is not positive sounds nothing and takes
no time, and a rest whose length is not positive takes no
time, the way a shape of no size draws nothing. A sound
flattens to its performance: the note events it sounds -
each a start beat, a pitch, a length, and a waveform, the
numbers all exact - in start order, with events that
start together ordered by pitch, then by length, and then
by waveform so the performance is canonical, plus the
total length in beats. Two sounds are equal when they are
the same performance - and performances that differ only
in a waveform differ. Each composition is a monoid, and the
two share one identity, the zero-length rest: a sequence
lasts the sum of its parts, sounds played together last as
long as the longer of them, and playing together is the
composition written `<>`. Transposing by zero changes
nothing, and transpositions add up. A sound is also given
a waveform: the wave block sets every event's waveform -
sine, triangle, or square - and a sound no wave block
touches is triangle throughout; where wave blocks nest,
the outer one wins for its whole subtree. The stage
renders a sound value the way it draws a picture value:
the console names it by its length (`= <sound: 8 beats>`,
the singular for exactly one beat), and a Play control on
the stage plays its performance through Web Audio - one
oscillator per event, of the event's own waveform, at the
stage's tempo - when the learner presses it. The tempo is
the stage's own setting, not part of any sound: it stands
beside Play, starts at 120 beats per minute, and steps
between 40 and 200; it changes how fast a performance
sounds, never what the performance is, so a sound means
the same at any tempo. Playing a sound from inside
a program is an effect and belongs to the monad layer,
which is still future; composing sounds is pure.
