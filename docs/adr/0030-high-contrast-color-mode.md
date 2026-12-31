# ADR 0030: High contrast - a Color Mode for blocks and chrome

Status: accepted, 2026-12-31. Issue #66.

## Context

Scratch's Settings menu carries Color Mode: a Default palette and a High Contrast palette, for learners who cannot separate the default category colours. Issue #66 recorded the same seat for Stroke. Two scope questions were open - what the mode changes, and how its colours are specified - and the maintainer settled both while taking the work up: the mode covers the blocks **and the whole chrome**, arranged the way Scratch arranges it.

The colours it must move live in three places today: the blocks' category hues (numbers in the block definitions, turned into fills by Blockly's Zelos renderer), the toolbox category colours (the same hues), and the chrome's colours (named constants in the Clay style package). Nothing named a palette, so nothing could be checked: a contrast claim could only be made by eye.

## Decision

- **The seat is Scratch's.** A Settings menu stands in the toolbar (a gear button, beside File), holding a Color Mode item with a submenu of exactly two choices, Default and High Contrast, the current one marked. The menu is the shell's, rendered beside the File menu it already owns.
- **Blocks and categories become styles, and the palettes become themes.** Block definitions name a category style instead of a hue, toolbox categories name a category style, and two Blockly themes - `stroke-default` and `stroke-high-contrast` - carry the two palettes as explicit primary/tertiary hex pairs per category. Switching is the workspace's own `setTheme`: one call repaints blocks, flyout and toolbox together. The default theme's pairs are the colours the Zelos renderer produces today, captured from the running site, so Default is the shipped look, unchanged; the harness locks one block's fill per category to the captured hexes so the migration cannot drift it.
- **The high-contrast palette keeps the hues and buys contrast.** Each category's primary is its default hue darkened until white block text on it reaches at least 4.5:1 (the WCAG AA floor for text); the tertiary darkens in step. The pairs are data in the theme table, and the harness computes the ratios from that table - the contrast claim is a checked fact, not an impression.
- **The chrome follows, in Clay.** The style package gains the high-contrast chrome colours as named constants beside the default ones, and the generated stylesheet scopes the high-contrast values under a `stroke-high-contrast` class on the page root: toolbar, panes, stage surround, console, menus and buttons take the second palette as one theme. The style suite checks the chrome's text-bearing pairs (text on its ground, per surface) against the same 4.5:1 floor, from the constants. The tag sheets, whose colours live in the glue, take their high-contrast paper and ink from the mode the glue applies, and the harness checks that pair too.
- **The setting is the shell's, stored like the autosave.** The glue owns a `stroke.color-mode` local storage key, publishes the stored mode as `window.strokeColorMode` before the shell starts (the shell reads it at startup the way it reads the build stamp, ADR 0016), and applies a change through `window.strokeSetColorMode`: storage, the root class, and the workspace theme move together, so a reload - including the harness's second page - opens in the stored mode. The setting never enters the project file: the format is the workspace serialization (ADR 0021), and the mode is not in it, so the same project opens identically on any machine.

## Consequences

- The Settings menu is born with one real item, per the standing rule that menus appear only with real contents (ADR 0021); the Language item of issue #64 gains its seat here when it lands.
- Two check sites guard contrast, each over its own palette: the style suite over the Clay constants, the harness over the theme table and the tag sheet pair. Neither can see the other's colours, and the ADR says so rather than pretending one check covers all.
- Blockly's `colourSecondary` is carried in each block style for completeness (a pale tint of the primary); the Zelos shapes Stroke draws do not paint with it - the rendered shades are the primary and the tertiary, which is what the capture found and what the checks lock.
