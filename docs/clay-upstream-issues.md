# Clay upstream issue drafts

Ready-to-file drafts for the Clay gaps catalogued in
[ADR 0014](adr/0014-clay-for-own-styles.md). Filing was attempted
on 2026-12-24 through the Muse GitHub App and refused
(`403 Resource not accessible by integration`): the App is
scoped to the maintainer's own repositories, and Clay's upstream
is [sebastiaanvisser/clay](https://github.com/sebastiaanvisser/clay)
(source repository named in the package's Hackage metadata).
Each draft below is one issue: title, then body. To file from a
machine with a personal GitHub login:

```sh
gh issue create --repo sebastiaanvisser/clay --title "<title>" --body "<body>"
```

All reports are against Clay **0.16.1**.

---

## 1. Media queries cannot be expressed without a media type (feature-only @media)

With Clay 0.16.1, `Clay.Stylesheet.query` requires a
`MediaType`, so a feature-only media query such as
`@media (max-width: 720px)` cannot be rendered. The closest form
is:

```haskell
query Clay.Media.all [Clay.Media.maxWidth (px 720)] $ ...
```

which renders `@media all and (max-width: 720px)`. That is
semantically equivalent for the common responsive case, so this
is not a blocker, but the feature-only form itself is
inexpressible.

Workaround used: accept the `all and ...` rendering.

Suggestion: a query variant that takes only `[Feature]`, or
making the media type optional in `query`.

---

## 2. Generic font families are missing the modern ui-*/system-ui families

`Clay.Font.GenericFontFamily` in Clay 0.16.1 covers the CSS 2.1
families (serif, sans-serif, monospace, cursive, fantasy). The
generic families added since - `system-ui`, `ui-serif`,
`ui-sans-serif`, `ui-monospace`, `ui-rounded`, `math`, `emoji`,
`fangsong` - have no values.

Passing `"ui-monospace"` through the named-family argument is
not a substitute: a quoted name is a font *name*, not the generic
keyword, so the meaning changes.

Workaround used: the raw property escape,
`"font-family" -: "ui-monospace, Menlo, Consolas, monospace"`.

Suggestion: add the missing `GenericFontFamily` values.

---

## 3. CSS-wide keywords (inherit/initial/unset) are unavailable for font-family

With Clay 0.16.1 there is no way to render
`font-family: inherit` through `Clay.Font.fontFamily` - the
function takes `[Text] -> [GenericFontFamily] -> Css` and has no
form for the CSS-wide keywords. The keyword form is the normal
way to make form controls use the surrounding font (they do not
inherit fonts by default).

Support for the global keywords varies by property across Clay:
some value types have `Inherit`/`Initial`/`Unset` instances and
some, like this one, structurally cannot take them.

Workaround used: the raw property escape,
`"font-family" -: "inherit"`.

Suggestion: a uniform way to use CSS-wide keywords with property
functions whose argument types cannot express them.

---

## 4. Rendered box-sizing/box-shadow always include legacy vendor prefixes; no config to omit them

With Clay 0.16.1, rendering `boxSizing borderBox` produces the
`-webkit-`, `-moz-`, `-ms-` and `-o-` prefixed declarations
alongside the standard property, and `boxShadow` does the same.
`Clay.Render.Config` has no option to emit only the standard
property. The prefixed forms of these two properties have been
unnecessary in browsers for many years, so every stylesheet
carries four dead declarations per use.

Workaround used: accept the extra declarations (they are
harmless; the standard property wins where supported).

Suggestion: a render configuration flag to drop vendor prefixes,
or updating the `Prefixed` sets of these properties to the plain
form.

---

## 5. No `inset` shorthand in Clay.Geometry

CSS `inset` (the 1- to 4-value shorthand for
top/right/bottom/left) has no counterpart in Clay 0.16.1's
`Clay.Geometry`: only the four longhands exist. The common
`inset: 0` (fill the positioned parent) must be written as four
declarations.

Workaround used: `top nil; right nil; bottom nil; left nil`.

Suggestion: add `inset` following the margin/padding pattern,
and the logical `inset-block` / `inset-inline` forms alongside.

---

## 6. Box shorthands require all four values (margin, padding, border-radius)

In Clay 0.16.1, `margin`, `padding` and `borderRadius` each take
exactly four sizes. The CSS 1-, 2- and 3-value forms -
`margin: 0.5rem`, `padding: 0.5rem 0.75rem` - cannot be written
except by repeating the values to fill four arguments.

Workaround used: repeat the values
(`padding (rem 0.5) (rem 0.75) (rem 0.5) (rem 0.75)`).

Suggestion: arity variants for the box shorthands (for example
list-taking or numbered forms), as some other shorthands in Clay
already have.

---

## 7. `border: none` cannot be expressed with the border shorthand

`Clay.Border.border` in Clay 0.16.1 requires a width, a stroke
and a color, so the common `border: none` has no direct form.

Workaround used: `border (px 0) none white`, which renders
`border: 0 none #ffffff` - visually equivalent, but it says two
things the author did not mean (a width and a color).

Suggestion: allow a stroke-only form of the shorthand, or a
dedicated value for the `none` case.
