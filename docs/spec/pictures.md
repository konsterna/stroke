# Pictures

Part of the [Stroke design specification](../SPEC.md) - the
Pictures section of "Two layers", filed here as its own
document.

A picture is a value (ADR 0017). It is built from a filled
circle, a filled rectangle, and the empty picture - each shape
centred on the origin - and composed with overlay: the picture
monoid, whose operation draws the later picture on top of the
earlier one and whose identity is the empty picture. Two
pictures are equal when they are the same drawing: flattened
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
the drawing, colorable and movable like any shape. Lines,
polygons, and text pictures are later phases.
