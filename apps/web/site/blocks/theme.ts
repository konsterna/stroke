// The two palettes, as Blockly themes (ADR 0030). Blocks name a
// category style, toolbox categories name a category style, and
// the themes below say what those styles paint in each Color
// Mode - so a mode switch is the workspace's own setTheme, and
// the palettes are data a check can read, not a renderer's mood.
//
// The categories, with the hue each has carried since its birth
// (the hues are history now; the hexes are the fact):
//   Values 230, Arithmetic 120, Choice 40, Binding 270,
//   Lists 345, Functions 175, Pictures 310, Sound 85.
//
// The default theme's pairs are the colours the Zelos renderer
// produced from those hues, captured from the running site on
// 2026-12-31: the primary is the block's fill (and the toolbox
// circle's ground), the tertiary its outline and inner shade.
// Blockly asks a block style for a secondary too; the Zelos
// shapes Stroke draws never paint with it, so it is carried as
// a pale tint of the primary for completeness.
//
// The high-contrast theme keeps each category's hue and darkens
// the primary until white block text on it reaches at least
// 4.5:1 (the WCAG AA floor for text); four categories already
// stood past the floor and are unchanged. The tertiary darkens
// in the same proportion it bears to its default primary. The
// harness recomputes every ratio from this table, so the claim
// is checked, not asserted.
//
// Like the rest of the glue, this file is a plain script: it
// loads after defs.js and before the category modules, and the
// themes are built at load time, before the editor is injected.

type StrokeColorMode = 'default' | 'high-contrast';

// The theme types, taken from the constructor the themes are
// built with (the house pattern for Blockly's types: typeof and
// InstanceType, as in lists.ts - the namespace itself is not
// in this compilation's scope).
type StrokeBlocklyTheme = InstanceType<typeof Blockly.Theme>;
type StrokeBlockStyle = NonNullable<
  ConstructorParameters<typeof Blockly.Theme>[1]
>[string];
type StrokeCategoryStyle = NonNullable<
  ConstructorParameters<typeof Blockly.Theme>[2]
>[string];

interface CategoryPalette {
  readonly style: string;
  readonly categoryStyle?: string;
  readonly primary: string;
  readonly tertiary: string;
  readonly highContrastPrimary: string;
  readonly highContrastTertiary: string;
}

const categoryPalettes: readonly CategoryPalette[] = [
  {style: 'values_blocks', categoryStyle: 'values_category', primary: '#5b67a5', tertiary: '#444d7c', highContrastPrimary: '#5b67a5', highContrastTertiary: '#444d7c'},
  {style: 'arithmetic_blocks', categoryStyle: 'arithmetic_category', primary: '#5ba55b', tertiary: '#447c44', highContrastPrimary: '#478147', highContrastTertiary: '#356135'},
  {style: 'choice_blocks', categoryStyle: 'choice_category', primary: '#a58c5b', tertiary: '#7c6944', highContrastPrimary: '#86724a', highContrastTertiary: '#655537'},
  {style: 'binding_blocks', categoryStyle: 'binding_category', primary: '#805ba5', tertiary: '#60447c', highContrastPrimary: '#805ba5', highContrastTertiary: '#60447c'},
  {style: 'lists_blocks', categoryStyle: 'lists_category', primary: '#a55b6d', tertiary: '#7c4452', highContrastPrimary: '#a55b6d', highContrastTertiary: '#7c4452'},
  {style: 'functions_blocks', categoryStyle: 'functions_category', primary: '#5ba59f', tertiary: '#447c77', highContrastPrimary: '#457e79', highContrastTertiary: '#345e5b'},
  {style: 'pictures_blocks', categoryStyle: 'pictures_category', primary: '#a55b99', tertiary: '#7c4473', highContrastPrimary: '#a55b99', highContrastTertiary: '#7c4473'},
  {style: 'sound_blocks', categoryStyle: 'sound_category', primary: '#86a55b', tertiary: '#657c44', highContrastPrimary: '#657c44', highContrastTertiary: '#4b5d33'},
  // The chain gear dialog's scaffolding blocks are no category:
  // a neutral blue-grey of their own, darkened by the same rule.
  {style: 'scaffolding_blocks', primary: '#5b80a5', tertiary: '#44607c', highContrastPrimary: '#55789b', highContrastTertiary: '#405a75'},
];

// A pale tint of a primary, for the secondary a block style
// must carry: the primary blended toward white.
function paleTint(primary: string): string {
  return Blockly.utils.colour.blend('#ffffff', primary, 0.55) ?? primary;
}

function strokeTheme(name: string, highContrast: boolean): StrokeBlocklyTheme {
  const blockStyles: Record<string, StrokeBlockStyle> = {};
  const categoryStyles: Record<string, StrokeCategoryStyle> = {};
  for (const palette of categoryPalettes) {
    const primary = highContrast ? palette.highContrastPrimary : palette.primary;
    const tertiary = highContrast ? palette.highContrastTertiary : palette.tertiary;
    blockStyles[palette.style] = {
      colourPrimary: primary,
      colourSecondary: paleTint(primary),
      colourTertiary: tertiary,
      hat: '',
    };
    if (palette.categoryStyle !== undefined) {
      categoryStyles[palette.categoryStyle] = {colour: primary};
    }
  }
  return new Blockly.Theme(name, blockStyles, categoryStyles);
}

const strokeDefaultTheme = strokeTheme('stroke-default', false);
const strokeHighContrastTheme = strokeTheme('stroke-high-contrast', true);

function strokeThemeForMode(mode: StrokeColorMode): StrokeBlocklyTheme {
  return mode === 'high-contrast' ? strokeHighContrastTheme : strokeDefaultTheme;
}
