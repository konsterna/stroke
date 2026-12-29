// Tags: the icon (ADR 0027).
//
// One part of the tags family of companion scripts - the
// parts under tags/, entered by tags.ts. This part is the
// tag glyph on a tagged block, and the followings it
// reports: the sheet rides the block's moves and folds on
// the icon's tellings.

// ----------------------------------------------------------------
// The icon: the tag glyph on the block.
//
// The glyph is Stroke's own luggage tag - an outline with its
// hole - drawn in the block's colours the way Blockly draws
// its icon shapes. It is small on purpose: the sheet is the
// face, and the glyph only says "tags live here". Its other
// work is following: Blockly tells an icon when its block's
// location changes - through drags, not only at their ends -
// and when its block collapses, and the sheet rides on those
// two tellings.

class TagIcon extends Blockly.icons.Icon {
  static readonly TYPE = new Blockly.icons.IconType<TagIcon>('stroke_tag');

  constructor(sourceBlock: BlockSvg) {
    super(sourceBlock);
  }

  override getType() {
    return TagIcon.TYPE;
  }

  override initView(pointerdownListener: (e: PointerEvent) => void): void {
    if (this.svgRoot) return;
    super.initView(pointerdownListener);
    const dom = Blockly.utils.dom;
    const svg = Blockly.utils.Svg;
    // The tag: a luggage-tag outline, point to the upper
    // right, with the hole its string goes through.
    dom.createSvgElement(
      svg.PATH,
      {
        'class': 'blocklyIconShape',
        'd':
          'M3.5,13.5 L3.5,7 Q3.5,3.5 7,3.5 L13.5,3.5 Q15,3.5 15,5 ' +
          'L15,10.5 L9.5,16 Q8,17.2 6.7,15.9 L3.5,13.5 z',
      },
      this.svgRoot,
    );
    dom.createSvgElement(
      svg.CIRCLE,
      {'class': 'blocklyIconSymbol', 'cx': 11.8, 'cy': 6.8, 'r': 1.7},
      this.svgRoot,
    );
    dom.addClass(this.svgRoot!, 'stroke-tag-icon');
  }

  override getWeight(): number {
    return 3;
  }

  override getSize(): Size {
    return new Blockly.utils.Size(17, 17);
  }

  override isClickableInFlyout(): boolean {
    return false;
  }

  // The sheet follows its block: the block's new location is
  // the sheet's cue to stand and tie again.
  override onLocationChange(blockOrigin: Coordinate): void {
    super.onLocationChange(blockOrigin);
    liveSheets.get(this.sourceBlock.id)?.layout();
  }

  // Clicking the glyph opens the first row's editor: the
  // sheet stands open already, so the click's work is editing.
  override onClick(): void {
    super.onClick();
    liveSheets.get(this.sourceBlock.id)?.openEditor(0);
  }

  // A collapsed block hides its sheet with itself; standing
  // back up brings it back.
  override updateCollapsed(): void {
    super.updateCollapsed();
    liveSheets
      .get(this.sourceBlock.id)
      ?.setHidden(this.sourceBlock.isCollapsed());
  }

  // The bubble interface, for the base icon's sake: this
  // icon has no bubble - the sheet is a drawing of the
  // glue's own, in the canvas - so the interface answers
  // with the sheet's standing.
  bubbleIsVisible(): boolean {
    return liveSheets.has(this.sourceBlock.id);
  }

  async setBubbleVisible(visible: boolean): Promise<void> {
    if (visible) {
      syncTagNotes(this.sourceBlock.workspace as WorkspaceSvg);
    }
  }

  getBubble() {
    return null;
  }
}
