# Sample projects

Ten small Stroke programs, ordered from the shortest to the
longest, that you can load and play with. Open one through the
toolbar's File menu - **Load from your computer** - and it
replaces what is in the workspace. The first six are single
expressions, evaluated live as always; the last four are
activities, which start when you press **Run** on the stage.

Every sample is loaded and checked by the verify harness
(`apps/web/verify/examples.mts`), so what this page says each
one does is what it does.

1. **01-first-picture.stroke.json** - A picture is a value:
   one circle drawn over Memo, two pictures composed with the
   overlay block. *Try this:* change the circle's radius from
   25 to 50 and watch it cover Memo's shell.
2. **02-little-house.stroke.json** - A house built from three
   pictures in one over chain: a rectangle for the walls, a
   triangle moved up for the roof, a circle moved into the
   corner for the sun. *Try this:* change the sun's move
   numbers from (72, 48) to (-72, 48) and it shines from the
   other corner instead.
3. **03-doubling-a-list.stroke.json** - Map uses a function
   on every item of a list: doubling [1, 2, 3, 4] gives
   [2, 4, 6, 8] in the console. *Try this:* change the 2 in
   the function to 10, or add another number to the list.
4. **04-how-many-altogether.stroke.json** - Fold walks a list
   carrying a running answer: adding [4, 5, 6] starting from
   0 gives 15. *Try this:* change the starting value from 0
   to 100 and the answer grows by exactly that.
5. **05-a-short-tune.stroke.json** - A sound is a value too:
   two notes in sequence, then two notes together as a
   chord; the console names its length, 4 beats, and the
   stage's Play control plays it. *Try this:* change the
   chord notes' lengths from 2 to 1 and the tune lasts
   3 beats.
6. **06-first-or-empty.stroke.json** - Match takes a value
   apart by its shape: an empty list would answer 0, and
   [7, 8, 9] answers its first item, 7. *Try this:* empty
   the list with its gear dialog and the answer becomes 0.
7. **07-click-follower.stroke.json** - An activity: the
   frame's three slots at work. A click on the stage becomes
   the model, [x, y], and the view draws a circle there.
   *Try this:* change the circle's radius in the view, or
   swap the circle for a rectangle.
8. **08-counting-seconds.stroke.json** - A tick carries the
   seconds since the run started; the model keeps them, and
   the view draws a circle three times the seconds across,
   capped at 60 by an if so it stays on the stage. *Try
   this:* change the 3 to 6 and the circle grows twice as
   fast, reaching the cap in half the time.
9. **09-click-painting.stroke.json** - The model can be a
   picture: the painting starts blank, and every click draws
   a new circle over it, so the stage keeps them all. *Try
   this:* change the painted circle's radius from 10 to 25
   for a bolder brush.
10. **10-drifting-ball.stroke.json** - The model is one
    number, the ball's position. Every tick adds 5, and an
    if in update wraps it back to -90 when it passes 90, so
    it crosses the stage forever. *Try this:* change the
    step from 5 to 20 - the ball hurries, and wraps just the
    same.
