# ADR 0001: Name Stroke; mascot a turtle named Memo

Status: accepted, 2026-12-23.

## Context

The product name and the mascot are separate decisions. The name
must contrast with "Scratch" itself: different on the surface, but
readable by insiders as "the reverse of Scratch". "Scratch" comes
from the DJ technique of scratching records. The mascot must
contrast with the Scratch Cat. The cat-and-dog rival pairing is
widespread but not universal (the native Japanese idiom pairs dog
with monkey; dogs are not indoor pets in every culture), so the
contrast cannot rest on a local idiom alone.

## Decision

- The name is **Stroke**. A scratch is rough scratching; a stroke
  is a gentle caress - and also a single drawn line, which ties the
  name to the Picture-drawing core of the language.
- The mascot is a **turtle**, personal name **Memo**. The contrast
  with the cat: slow and steady against agile, long-lived, carries
  its home. The turtle is also programming education's original
  character (Logo), from which Scratch itself descends.
- Memo is a **stateless value, not a pen agent**. The classic Logo
  turtle hides position, heading, and pen state and is driven by
  commands; Stroke's turtle must not be that. Poses are Picture
  values returned by functions; movement is a function of time or
  of an explicit Model. If a turtle-drawing API appears at all,
  turtle state is an explicit value threaded through pure functions
  (a later State-monad example), never a hidden global pen.
- Memo's character trait is memoisation: Memo always answers the
  same to the same request. Referential transparency is teachable
  through the character ("Memo remembers, so Memo does not need to
  work it out twice").
- Memo's signature sound is the shell knock **"tok"**, used for
  block snap and for Memo's replies in tutorials. Turtles are
  near-silent, so Memo has no cry.

## Rejected

- Names: Compose (the function-composition double meaning is
  strong, but it collides head-on with Jetpack Compose); Pure
  (unmarked, pure functions - but a functional language named Pure
  already exists); Spin (a record playing normally against one
  being scratched; too few people would read it).
- Mascots: Dog (the classic rival, but a dog is the animal that
  obeys commands - the procedural metaphor in mascot form); Mouse
  (cat-and-mouse is a global cartoon pair and "mouse" is also the
  pointing device, but mouse mascots read as existing cartoon
  properties); Bird (flies and sings against the land cat, but bird
  mascots are crowded).

## Consequences

The name and mascot carry the thesis before any text is read: the
gentle inverse of scratching, and the ancestor character returned
without its hidden state. Anyone who knows turtle graphics is
expected to notice that this turtle holds no pen.
