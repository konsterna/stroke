# Implemented blocks

Part of the [Stroke design specification](../SPEC.md) - the
catalogue from the implementation summary: the block subset
implemented so far, identical in the editor, the core parser,
and the evaluator; any other block type is refused by name.

  - `stroke_number` - a number literal (Values).
  - `stroke_text` - a text literal (Values).
  - `stroke_bool` - a boolean literal, true or false (Values).
  - `stroke_add`, `stroke_subtract`, `stroke_multiply`,
    `stroke_divide` - the four arithmetic operations (Arithmetic).
  - `stroke_compare` - a comparison of two values, one of
    =, ≠, <, ≤, >, ≥ (Choice).
  - `stroke_logic` - a combination of two booleans, one of
    and, or; short-circuiting (Choice).
  - `stroke_and_chain` - a chain of booleans under one
    container, true only when every row is true; the gear
    dialog adds and removes rows. Sugar for the logic block:
    its rows fold from the top into nested ands, and the
    short circuit survives the fold (Choice, ADR 0024).
  - `stroke_or_chain` - a chain of booleans under one
    container, true when any row is true; the gear dialog
    adds and removes rows. Sugar for the logic block: its
    rows fold from the top into nested ors, and the short
    circuit survives the fold (Choice, ADR 0024).
  - `stroke_not` - a negation of a boolean (Choice).
  - `stroke_if` - a choice between two values (Choice).
  - `stroke_match` - a choice by a value's shape: the value
    in its header, and a stack of case blocks in its mouth;
    the cases are tried from the top, the first pattern that
    fits wins, and a value no case fits is a named refusal
    (Choice, ADR 0025).
  - `stroke_match_case` - one case of a match: a pattern
    and the body that is its answer; it stacks in a match's
    mouth and nowhere else (Choice, ADR 0025).
  - `stroke_pattern_number`, `stroke_pattern_text`,
    `stroke_pattern_bool` - literal patterns: each fits a
    value that is exactly the literal it carries (Choice,
    ADR 0025).
  - `stroke_pattern_name` - a name pattern: fits any value,
    and binds it to its name in the case's body (Choice,
    ADR 0025).
  - `stroke_pattern_any` - the anything pattern: fits any
    value, and binds nothing (Choice, ADR 0025).
  - `stroke_pattern_empty` - the empty-list pattern: fits
    the empty list, and nothing else (Choice, ADR 0025).
  - `stroke_pattern_cons` - a cons pattern: the first
    pattern fits a list's first item, the second fits the
    rest of the list; its two inputs hold patterns of their
    own, so patterns nest (Choice, ADR 0025).
  - `stroke_pattern_tick` - a tick pattern: fits a tick
    event, the pattern it holds fitting the seconds the tick
    carries (Choice, ADR 0026).
  - `stroke_pattern_click` - a click pattern: fits a click
    event, its two patterns fitting the click's two
    coordinates (Choice, ADR 0026).
  - `stroke_activity` - the activity frame: the program
    skeleton itself, one top-level block holding the three
    expressions of an activity in its labelled inputs -
    Initialize, Update Model, and Draw Updated Model, over
    the init, update, and view expressions; a workspace
    holding one is a program the shell runs, not an
    expression it evaluates (Choice, ADR 0026).
  - `stroke_let` - an immutable binding (Binding).
  - `stroke_var` - a reference to a name bound by a `let`
    (Binding).
  - `stroke_list` - a list of values, in order; the gear dialog
    adds and removes items (Lists, the first block of its
    category).
  - `stroke_map` - a function used on every item of a list:
    the list of its answers, in the same order (Lists).
  - `stroke_filter` - the items of a list a predicate answers
    true for, in the same order (Lists).
  - `stroke_fold` - a list folded to one value by a step
    function, from a starting value, from the left (Lists).
  - `stroke_lambda` - a function of one input: the parameter
    name, and the body that is its answer (Functions, the first
    block of its category).
  - `stroke_apply` - a call of a function with a value: the
    answer is the function's body, with the value standing
    where the parameter's name stood (Functions).
  - `stroke_circle` - a filled circle of the given radius: a
    picture (Pictures, the first block of its category).
  - `stroke_rectangle` - a filled rectangle of the given
    width and height: a picture (Pictures).
  - `stroke_line` - a straight line from the origin to the
    point the two given numbers name, stroked in the color
    that reaches it: a picture (Pictures).
  - `stroke_triangle` - a filled triangle of the given base
    width and height, its base centred on the origin: a
    picture (Pictures).
  - `stroke_text_picture` - a piece of text, drawn as a
    picture at the stage's fixed text size: a picture
    (Pictures).
  - `stroke_blank` - the empty picture: nothing drawn, the
    identity of overlay (Pictures).
  - `stroke_memo` - Memo himself, as a picture (Pictures).
  - `stroke_overlay` - two pictures drawn one over the other,
    the second on top of the first (Pictures).
  - `stroke_over_chain` - a chain of pictures under one
    container, each row drawn on top of the ones above it; the
    gear dialog adds and removes rows. Sugar for the overlay
    block: its rows fold from the top into nested overlays
    (Pictures, ADR 0022).
  - `stroke_color` - a picture painted in a color: the color
    is a block of its own, in the block's first input
    (Pictures).
  - `stroke_named_color` - one of the eleven named palette
    colors, picked by name: a color value (Pictures).
  - `stroke_rgb` - a color mixed from three numbers: how much
    red, how much green, how much blue (Pictures).
  - `stroke_move` - a picture moved right and up by the two
    given numbers (Pictures).
  - `stroke_rotate` - a picture turned counter-clockwise by
    the given number of degrees (Pictures).
  - `stroke_scale` - a picture scaled by the given factor
    (Pictures).
  - `stroke_note` - a note: a pitch (a MIDI note number, 60
    is middle C) sounded for the given number of beats: a
    sound (Sound, the first block of its category).
  - `stroke_rest` - silence for the given number of beats:
    a sound with no notes in it, only time (Sound).
  - `stroke_sequence` - two sounds in sequence, the second
    starting when the first ends: a melody (Sound).
  - `stroke_sequence_chain` - a chain of sounds under one
    container, each row starting when the rows above it end;
    the gear dialog adds and removes rows. Sugar for the
    sequence block: its rows fold from the top into nested
    sequences (Sound, ADR 0023).
  - `stroke_together` - two sounds starting together, the
    whole lasting as long as the longer of them: a chord
    (Sound).
  - `stroke_together_chain` - a chain of sounds under one
    container, every row starting together; the gear dialog
    adds and removes rows. Sugar for the together block: its
    rows fold from the top into nested togethers (Sound,
    ADR 0023).
  - `stroke_transpose` - a sound with every pitch shifted
    by the given number of semitones (Sound).
  - `stroke_pitch` - a pitch chosen by name: a note name
    and an octave, standing for its MIDI note number (C in
    octave 4 is 60). A number, spelled the way music is
    read (Sound, ADR 0020 as amended).
  - `stroke_wave` - a sound with every note given the one
    waveform - sine, triangle, or square; where wave blocks
    nest, the outer one wins (Sound, ADR 0020 as amended).
