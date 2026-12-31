// The toolbox categories, drawn the Scratch way (ADR 0006): a
// narrow strip where each category is its own colour as a filled
// circle, a simple glyph inside the circle, and the category name
// as a small label under it. Blockly's toolbox is one unit -
// strip and flyout together - and this file only changes how a
// category row is built, through Blockly's supported surface for
// exactly that: a toolbox category class of our own, registered
// over the default one (Blockly.registry, below). No Blockly
// internals are patched, and no Scratch asset, name, or icon is
// used: the glyphs are original minimal geometry, drawn here.
//
// The glyphs, one per category, each a white mark on the colour:
//   Values     "123" - a value is something you can name and count
//   Pictures   a sun over hills - a drawing, the classic picture mark
//   Sound      a music note - a value you can hear
//   Arithmetic a plus sign, the first operation a learner meets
//   Choice     a fork - one path in, two paths out
//   Binding    an equals sign - a name standing for a value
//   Functions  an arrow - a value in, an answer out
//   Lists      stacked lines - many values in a row
// A category this file does not know gets a plain dot, so a new
// category still renders until its glyph is drawn.
//
// The glyph is keyed by the category's style name
// (values_category, pictures_category, ...), never by its
// displayed name: since localization (ADR 0032) the name is a
// translated label - 値 in Japanese, 값 in Korean - while the
// style name is the category's identity in every language.
// Keying on the name made every glyph fall back to the plain
// dot in any language but English (issue #91).
//
// Like the rest of the glue, this file is a plain script, not a
// module: index.html loads it after defs.js and before glue.js,
// and registering the class is a load-time act - it must have
// happened before glue.ts injects the editor and the toolbox is
// built from these categories.

function categoryGlyphSvg(styleName: string): string {
  const open =
    '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">';
  const close = '</svg>';
  const text = (glyph: string, fontSize: number, y: number): string =>
    open +
    '<text x="12" y="' +
    String(y) +
    '" text-anchor="middle" fill="#ffffff" font-weight="700" font-size="' +
    String(fontSize) +
    '">' +
    glyph +
    '</text>' +
    close;
  const stroke =
    'stroke="#ffffff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"';
  switch (styleName) {
    case 'values_category':
      return text('123', 8, 15);
    case 'pictures_category':
      return (
        open +
        '<circle cx="8.6" cy="8.6" r="3" fill="#ffffff"/>' +
        '<path d="M3.5 20.5 L9.5 13.5 L13.5 17.5 L16.5 14.5 L20.5 20.5 Z" fill="#ffffff"/>' +
        close
      );
    case 'sound_category':
      // A quarter note: an oval head, tilted, a stem rising
      // from its right side, and a flag curving off the stem.
      return (
        open +
        '<ellipse cx="8.4" cy="17.4" rx="3.6" ry="2.7" fill="#ffffff" transform="rotate(-18 8.4 17.4)"/>' +
        '<path d="M11.6 16.6 V6.4 M11.6 6.4 Q16.2 7.6 16.6 11.8" ' +
        stroke +
        '/>' +
        close
      );
    case 'arithmetic_category':
      return text('+', 17, 17.5);
    case 'choice_category':
      return (
        open +
        '<path d="M12 4 V10 M12 10 L6 16 M12 10 L18 16" ' +
        stroke +
        '/><circle cx="6" cy="18.6" r="1.8" fill="#ffffff"/>' +
        '<circle cx="18" cy="18.6" r="1.8" fill="#ffffff"/>' +
        close
      );
    case 'binding_category':
      return (
        open +
        '<rect x="6" y="8.4" width="12" height="2.4" rx="1.2" fill="#ffffff"/>' +
        '<rect x="6" y="13.2" width="12" height="2.4" rx="1.2" fill="#ffffff"/>' +
        close
      );
    case 'functions_category':
      return (
        open +
        '<path d="M4.5 12 H19 M13.8 6.2 L19.5 12 L13.8 17.8" ' +
        stroke +
        '/>' +
        close
      );
    case 'lists_category': {
      const rows = [6.4, 12, 17.6]
        .map(
          (y) =>
            '<circle cx="5.4" cy="' +
            String(y) +
            '" r="1.6" fill="#ffffff"/><rect x="9" y="' +
            String(y - 1.1) +
            '" width="10" height="2.2" rx="1.1" fill="#ffffff"/>',
        )
        .join('');
      return open + rows + close;
    }
    default:
      return open + '<circle cx="12" cy="12" r="3" fill="#ffffff"/>' + close;
  }
}

// A toolbox category that renders its icon as the Scratch-style
// circle: the category colour fills the circle (Blockly has
// already parsed colour_ to a hex string by the time the DOM is
// created), and the glyph for the category's style name - its
// language-independent identity, carried on the definition the
// category was built from - sits inside it.
// The name label is Blockly's own, unchanged; style.css arranges
// circle over label and dresses the selected state.
class StrokeToolboxCategory extends Blockly.ToolboxCategory {
  protected override createIconDom_(): Element {
    const icon = super.createIconDom_();
    icon.classList.add('stroke-category-circle');
    icon.innerHTML = categoryGlyphSvg(
      this.toolboxItemDef_.categorystyle ?? '',
    );
    if (icon instanceof HTMLElement) {
      icon.style.backgroundColor = this.colour_;
      icon.style.display = 'inline-flex';
    }
    return icon;
  }

  // Blockly's default draws the category colour as a strip down
  // the row's left edge. Here the colour already fills the
  // circle, so the strip would say the same thing twice; this
  // hook is where the default would draw it, and it deliberately
  // draws nothing.
  protected override addColourBorder_(colour: string): void {
    void colour;
  }
}

// Registering over the default category class (the registration
// name is the default's own, and the true is the registry's
// allow-overrides flag) makes every category in the toolbox an
// instance of the class above. This is Blockly's documented way
// to restyle categories; the toolbox, the flyout, and selection
// all stay Blockly's.
Blockly.registry.register(
  Blockly.registry.Type.TOOLBOX_ITEM,
  Blockly.ToolboxCategory.registrationName,
  StrokeToolboxCategory,
  true,
);
