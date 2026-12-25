# Pictures

Part of the [Stroke design specification](../SPEC.md) - the
Pictures section of "Two layers", filed here as its own
document.

A picture is a value (ADR 0017). It is built from a filled
circle, a filled rectangle, a line, a filled triangle, a text
picture, and the empty picture - each shape centred on the
origin - and composed with overlay: the picture monoid, whose
operation draws the later picture on top of the earlier one
and whose identity is the empty picture. The line runs from
the origin to a point and is stroked, not filled: the color
that reaches it is its stroke color, drawn at one fixed
width (3 logical units, the core's `lineStrokeWidth`). The
triangle's base is centred on the origin, its apex above the
base's centre. The text picture's words are any text value,
drawn at one fixed size (16 logical units tall, the core's
`textFontSize`), centred on the origin, in the shell's
rounded font stack, filled with the color that reaches them;
the renderer's y-flip is per-coordinate, never a mirroring
scale, so the words always read the right way round
(ADR 0019). A shape with a non-positive size - and a line
that goes nowhere - draws nothing.
Two pictures are equal when they are the same drawing: flattened
to their leaves, in drawing order, with colors and transforms
pushed down onto the shapes they wrap. A color is a value
(ADR 0018): one of eleven named palette colors, or a color
mixed from three numbers - how much red, how much green,
how much blue - kept exactly as written and resolved
(rounded to whole numbers, and clamped to the range 0-255)
only when a renderer asks for its hex. Like any value, a
color can be computed, named with a `let`, and passed to a
function. A color applies to a whole picture subtree (the
color nearest a shape paints it; a shape no color reaches
is drawn in Memo's teal, the default). The
transforms are functions from picture to picture: move (right,
up), turn (counter-clockwise, in degrees), scale (one uniform
factor). Coordinates are the mathematics convention - origin
at the centre of the stage, y up - and the stage renders a
picture value as SVG on a fixed logical canvas, x from -100
to 100 and y from -75 to 75, flipping the y axis at the
rendering boundary only. Memo himself is a picture: a leaf of
the drawing, colorable and movable like any shape. A general
polygon - a list of points - is a later phase.
