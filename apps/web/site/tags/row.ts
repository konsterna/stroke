// Tags: the row (ADR 0027).
//
// One part of the tags family of companion scripts - the
// parts under tags/, entered by tags.ts. This part is one
// tag's row in its sheet: the claim's face - its chip, its
// words, its correction when it misses, and the reason
// under it when it cannot be checked - and the editor that
// opens in the row when the claim is restated.

// What the row's editor needs beyond the tag itself: whether
// the block is the activity frame (its editor writes events,
// not givens), the target function's parameter names (what
// given names complete from), and the kind of the answer
// the check met (what the answer blank adapts to). All three
// are the shell's report's, handed down by the sheet.
interface TagEditorContext {
  readonly activity: boolean;
  readonly params: readonly string[];
  readonly answerKind: TagAnswerKindName | null;
}

// What a row asks of its sheet: the things a learner can do
// to a tag from its row, and a relayout when the editor
// grows or shrinks a row.
interface TagRowHost {
  rowEditRequested(index: number): void;
  rowEdited(index: number, tag: StoredTag): void;
  rowRemoved(index: number): void;
  rowLayoutChanged(): void;
}

// One given's editor controls: its row's element and its two
// blanks, the name and the value.
interface GivenRowControls {
  readonly row: HTMLDivElement;
  readonly nameInput: HTMLInputElement;
  readonly valueInput: HTMLInputElement;
}

// One event's editor controls: its row's element, the kind
// blank, and the number blanks - a tick's seconds, or a
// click's two coordinates, the second standing hidden for a
// tick. An event whose stored text the editor cannot split
// into its parts rides as raw text instead, carried through
// an edit untouched: the carrier does not rewrite what it
// cannot read, and the core judges the text as ever.
interface EventRowControls {
  readonly row: HTMLDivElement;
  readonly kindSelect: HTMLSelectElement | null;
  readonly firstInput: HTMLInputElement;
  readonly secondInput: HTMLInputElement | null;
  readonly rawText?: string;
}

// A serial for editor datalist ids: each open editor names
// its own list, so two sheets never share one.
let editorSerial = 0;

class TagRow {
  private readonly host: TagRowHost;
  private readonly rowIndex: number;
  private readonly group: SVGGElement;
  private readonly chipGroup: SVGGElement;
  private readonly chipCircle: SVGCircleElement;
  private readonly chipTriangle: SVGPathElement;
  private readonly chipGlyph: SVGTextElement;
  private readonly leadElement: SVGTextElement;
  private readonly arrowPath: SVGPathElement;
  private readonly answerElement: SVGTextElement;
  private readonly actualElement: SVGTextElement;
  private readonly belowElement: SVGTextElement;
  private editorObject: SVGForeignObjectElement | null = null;
  private editorContainer: HTMLDivElement | null = null;
  private givenRows: GivenRowControls[] = [];
  private eventRows: EventRowControls[] = [];
  private answerControl: HTMLInputElement | HTMLSelectElement | null =
    null;
  private editorActivity = false;
  private editorParams: readonly string[] = [];
  private datalistId = '';
  private editorHeight = EDITOR_BASE_HEIGHT;
  private editing = false;
  private faceLead: string | null = null;
  private faceBindings = '';
  private faceAnswer = '';
  private faceActual: string | null = null;
  private faceBelow = '';
  private faceState: TagNoteStateName = 'blind';
  private laidOutHeight = 0;

  constructor(parent: SVGGElement, host: TagRowHost, index: number) {
    this.host = host;
    this.rowIndex = index;
    const dom = Blockly.utils.dom;
    const svg = Blockly.utils.Svg;
    this.group = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-row', 'data-tag-index': String(index)},
      parent,
    ) as SVGGElement;
    // A press on the row is the sheet's business, never the
    // workspace's: the workspace would read it as the start
    // of a pan or a block drag.
    this.group.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });

    this.chipGroup = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-chip', 'data-state': 'blind'},
      this.group,
    ) as SVGGElement;
    this.chipCircle = dom.createSvgElement(
      svg.CIRCLE,
      {cx: 14, cy: 14, r: 7.5, fill: SHEET_LOOK.stateColours.blind},
      this.chipGroup,
    ) as SVGCircleElement;
    // The unreadable state's chip (issue #95): a yellow
    // warning triangle in place of the circle, the
    // exclamation standing where the state's glyph stands.
    // Hidden until the row's state calls for it.
    this.chipTriangle = dom.createSvgElement(
      svg.PATH,
      {
        'class': 'stroke-tag-warning',
        'd': 'M14 5.5 L22.8 20.5 L5.2 20.5 Z',
        'fill': SHEET_LOOK.warningFill,
        'stroke': SHEET_LOOK.warningEdge,
        'stroke-width': 1.2,
        'stroke-linejoin': 'round',
        'style': 'display: none',
      },
      this.chipGroup,
    ) as SVGPathElement;
    this.chipGlyph = dom.createSvgElement(
      svg.TEXT,
      {
        'x': 14,
        'y': 18,
        'text-anchor': 'middle',
        'font-size': 11,
        'font-weight': 'bold',
        'fill': '#FFFFFF',
      },
      this.chipGroup,
    ) as SVGTextElement;
    this.chipGlyph.appendChild(document.createTextNode('?'));

    this.leadElement = dom.createSvgElement(
      svg.TEXT,
      {
        'x': 28,
        'y': 19,
        'class': 'stroke-tag-claim',
        'font-size': 13,
        'fill': SHEET_LOOK.text,
      },
      this.group,
    ) as SVGTextElement;
    this.arrowPath = dom.createSvgElement(
      svg.PATH,
      {
        'class': 'stroke-tag-arrow',
        'd': ARROW_PATH,
        'stroke': SHEET_LOOK.faded,
        'stroke-width': 1.3,
        'fill': 'none',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      this.group,
    ) as SVGPathElement;
    this.answerElement = dom.createSvgElement(
      svg.TEXT,
      {
        'x': 28,
        'y': 19,
        'class': 'stroke-tag-answer',
        'font-size': 13,
        'fill': SHEET_LOOK.text,
      },
      this.group,
    ) as SVGTextElement;
    this.actualElement = dom.createSvgElement(
      svg.TEXT,
      {
        'x': 28,
        'y': 19,
        'class': 'stroke-tag-actual',
        'font-size': 13,
        'font-weight': 'bold',
        'fill': SHEET_LOOK.actual,
      },
      this.group,
    ) as SVGTextElement;
    this.belowElement = dom.createSvgElement(
      svg.TEXT,
      {
        'x': 28,
        'y': 40,
        'class': 'stroke-tag-below',
        'font-size': 12,
        'fill': SHEET_LOOK.verdictColours.blind,
      },
      this.group,
    ) as SVGTextElement;

    const removeGroup = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-remove'},
      this.group,
    ) as SVGGElement;
    dom.createSvgElement(
      svg.RECT,
      {x: -11, y: -12, width: 22, height: 26, fill: '#000000', 'fill-opacity': 0},
      removeGroup,
    );
    const removeGlyph = dom.createSvgElement(
      svg.TEXT,
      {
        'text-anchor': 'middle',
        'font-size': 11,
        'fill': SHEET_LOOK.faded,
      },
      removeGroup,
    ) as SVGTextElement;
    removeGlyph.appendChild(document.createTextNode('✕'));
    removeGroup.setAttribute('transform', 'translate(0, 19)');
    removeGroup.addEventListener('click', (event) => {
      event.stopPropagation();
      this.host.rowRemoved(this.rowIndex);
    });
    this.group.addEventListener('click', () => {
      if (!this.editing) this.host.rowEditRequested(this.rowIndex);
    });
    // The remove button rides at the sheet's right edge; the
    // row's layout moves it there.
    this.removeGroup = removeGroup;
  }

  private readonly removeGroup: SVGGElement;

  isEditing(): boolean {
    return this.editing;
  }

  // The claim's prefix as one string - the lead and its
  // parenthesised bindings - for measuring: the face draws
  // it as two spans, but its width is one width.
  private facePrefix(): string {
    return this.faceLead === null
      ? ''
      : `${this.faceLead} (${this.faceBindings})`;
  }

  // The width this row's words ask for: the chip's place,
  // the longer of the claim (its prefix, the arrow's run,
  // its answer, and a miss's real answer after it) and the
  // words under the claim, and the remove button's place.
  // While editing, the editor's own width.
  contentWidth(): number {
    if (this.editing) return EDITOR_WIDTH + 16;
    const claimWidth =
      this.measuredWidth(this.leadElement, this.facePrefix()) +
      (this.faceLead === null ? 0 : ARROW_LENGTH + 10) +
      this.measuredWidth(this.answerElement, this.faceAnswer) +
      (this.faceActual === null
        ? 0
        : 6 + this.measuredWidth(this.actualElement, this.faceActual));
    const longest = Math.max(
      claimWidth,
      this.measuredWidth(this.belowElement, this.faceBelow),
    );
    return longest + 28 + 24;
  }

  // Lay the row out at a height in its sheet, across the
  // sheet's width, and answer the height it stands at.
  layout(top: number, width: number): number {
    this.group.setAttribute('transform', `translate(0, ${top})`);
    this.removeGroup.setAttribute(
      'transform',
      `translate(${width - 11}, 19)`,
    );
    if (this.editing) {
      this.chipGroup.style.display = 'none';
      this.leadElement.style.display = 'none';
      this.arrowPath.style.display = 'none';
      this.answerElement.style.display = 'none';
      this.actualElement.style.display = 'none';
      this.belowElement.style.display = 'none';
      if (this.editorObject !== null) {
        this.editorObject.style.display = 'block';
        this.editorObject.setAttribute(
          'height',
          String(this.editorHeight),
        );
      }
      this.laidOutHeight = this.editorHeight + 6;
      return this.laidOutHeight;
    }
    if (this.editorObject !== null) {
      this.editorObject.style.display = 'none';
    }
    // The unreadable face (issue #95): no claim stands in
    // the row - there is no claim to draw - so the row is
    // one line: the warning chip and the short label where
    // the claim would stand, never an empty claim line
    // above a sentence.
    const unreadable = this.faceState === 'unreadable';
    this.chipGroup.style.display = 'block';
    this.leadElement.style.display = unreadable ? 'none' : 'block';
    this.answerElement.style.display = unreadable ? 'none' : 'block';
    this.actualElement.style.display =
      this.faceActual === null ? 'none' : 'block';
    this.chipGroup.setAttribute('data-state', this.faceState);
    this.chipCircle.setAttribute('fill', SHEET_LOOK.stateColours[this.faceState]);
    this.chipCircle.style.display = unreadable ? 'none' : 'block';
    this.chipTriangle.style.display = unreadable ? 'block' : 'none';
    this.chipTriangle.setAttribute('fill', SHEET_LOOK.warningFill);
    this.chipTriangle.setAttribute('stroke', SHEET_LOOK.warningEdge);
    this.chipGlyph.textContent = STATE_GLYPHS[this.faceState];
    this.chipGlyph.setAttribute(
      'fill',
      unreadable ? SHEET_LOOK.warningText : '#FFFFFF',
    );
    this.drawClaim();
    this.belowElement.textContent = this.faceBelow;
    this.belowElement.setAttribute(
      'fill',
      SHEET_LOOK.verdictColours[this.faceState],
    );
    this.belowElement.setAttribute('y', unreadable ? '19' : '40');
    const hasBelow = this.faceBelow !== '';
    this.belowElement.style.display = hasBelow ? 'block' : 'none';
    this.laidOutHeight = unreadable ? 30 : hasBelow ? 52 : 30;
    return this.laidOutHeight;
  }

  // Draw the claim from its parts: the lead in bold and its
  // bindings in parentheses, the drawn arrow, and the
  // answer, each standing where the one before it ends. A
  // claim with no lead - a value tag's - is its answer
  // alone, standing where the chip leaves off. A claim that
  // missed strikes its answer through, and the real answer
  // stands after it in bold red: the correction is in the
  // claim itself, in the one line.
  private drawClaim(): void {
    this.leadElement.replaceChildren();
    if (this.faceLead !== null) {
      const dom = Blockly.utils.dom;
      const svg = Blockly.utils.Svg;
      const leadSpan = dom.createSvgElement(
        svg.TSPAN,
        {'class': 'stroke-tag-lead', 'font-weight': 'bold'},
        this.leadElement,
      ) as SVGTSpanElement;
      leadSpan.appendChild(document.createTextNode(this.faceLead));
      const bindingsSpan = dom.createSvgElement(
        svg.TSPAN,
        {'class': 'stroke-tag-bindings'},
        this.leadElement,
      ) as SVGTSpanElement;
      bindingsSpan.appendChild(
        document.createTextNode(` (${this.faceBindings})`),
      );
    }
    const prefixWidth = this.measuredWidth(
      this.leadElement,
      this.facePrefix(),
    );
    let answerX = 28;
    if (this.faceLead !== null) {
      this.arrowPath.style.display = 'block';
      this.arrowPath.setAttribute(
        'transform',
        `translate(${28 + prefixWidth + 5}, 14)`,
      );
      answerX = 28 + prefixWidth + 5 + ARROW_LENGTH + 5;
    } else {
      this.arrowPath.style.display = 'none';
    }
    this.answerElement.setAttribute('x', String(answerX));
    this.answerElement.setAttribute(
      'text-decoration',
      this.faceActual === null ? 'none' : 'line-through',
    );
    this.answerElement.textContent = this.faceAnswer;
    if (this.faceActual !== null) {
      const answerWidth = this.measuredWidth(
        this.answerElement,
        this.faceAnswer,
      );
      this.actualElement.setAttribute(
        'x',
        String(answerX + answerWidth + 6),
      );
      this.actualElement.textContent = this.faceActual;
    }
  }

  // Show a face: the claim's parts, the real answer when
  // the claim missed, the words under the claim, and the
  // state, as the shell worded them. An empty answer and
  // nothing under it - the state has not arrived yet -
  // leaves the chip standing alone, which is honest: the
  // tag is tied on, and its check is on its way.
  showFace(
    lead: string | null,
    bindings: string,
    answer: string,
    actual: string | null,
    below: string,
    state: TagNoteStateName,
  ): void {
    this.faceLead = lead;
    this.faceBindings = bindings;
    this.faceAnswer = answer;
    this.faceActual = actual;
    this.faceBelow = below;
    this.faceState = state;
  }

  // Open the editor in the row, built fresh from the tag and
  // what the shell's report says about its target: a fresh
  // build each time, because the editor's rows are the tag's
  // own count of givens or events, and no standing editor
  // could be the right shape for the next tag but by luck.
  showEditor(tag: StoredTag, context: TagEditorContext): void {
    this.editing = true;
    this.buildEditor(tag, context);
    this.answerControl?.focus();
  }

  // Close the editor, back to the row's face.
  showView(): void {
    this.editing = false;
  }

  // Whether the open editor still stands as it opened:
  // every blank the learner writes in is empty (the name
  // blanks are the editor's own seeding, and do not count).
  // A pristine editor may be rebuilt when the facts it was
  // built without arrive; one the learner has written in is
  // theirs, and is never rebuilt under them.
  isPristine(): boolean {
    if (!this.editing) return false;
    if ((this.answerControl?.value ?? '') !== '') return false;
    for (const controls of this.givenRows) {
      if (controls.valueInput.value !== '') return false;
    }
    for (const controls of this.eventRows) {
      if (controls.rawText !== undefined) return false;
      if (controls.firstInput.value !== '') return false;
      if ((controls.secondInput?.value ?? '') !== '') return false;
    }
    return true;
  }

  // Build the editor: a small form in a foreign object, the
  // claim laid out as the notation it will stand as - the
  // lead word over its rows of givens (a name blank, which
  // completes from the function's parameters, and a value
  // blank) or of events (a kind blank and its numbers), then
  // the arrow and the answer blank. The answer blank adapts
  // to the kind of answer the check met: a switch of the two
  // booleans, a picker over the named colors, a plain blank
  // for the rest - and a claimed answer that fits no switch
  // keeps the plain blank, so an edit never loses the
  // learner's words to the adaptation. Rows whose value
  // blanks are left empty are left out when the edit is
  // done, so a learner clears a given by clearing its value,
  // and a tag with no givens left is the value tag it reads
  // as. The form is HTML inside the sheet's SVG, the way
  // Blockly's own text-input bubble keeps its textarea.
  private buildEditor(tag: StoredTag, context: TagEditorContext): void {
    const dom = Blockly.utils.dom;
    const svg = Blockly.utils.Svg;
    if (this.editorObject !== null) {
      this.editorObject.remove();
      this.editorObject = null;
    }
    this.editorActivity = context.activity;
    this.editorParams = context.params;
    this.givenRows = [];
    this.eventRows = [];
    const editorObject = dom.createSvgElement(
      svg.FOREIGNOBJECT,
      {x: 4, y: 2, width: EDITOR_WIDTH, height: EDITOR_BASE_HEIGHT},
      this.group,
    );
    this.editorObject = editorObject;

    const container = document.createElement('div');
    container.className = 'stroke-tag-editor';
    this.editorContainer = container;
    container.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    container.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    // A click inside the editor is the editor's, never the
    // row's: the row's own click opens the editor, and the
    // Done press that closes it must not bubble up and open
    // it again in the same gesture.
    container.addEventListener('click', (event) => {
      event.stopPropagation();
    });

    const leadLine = document.createElement('div');
    leadLine.className = 'stroke-tag-sentence';
    const leadWord = document.createElement('span');
    leadWord.className = 'stroke-tag-lead-word';
    leadWord.textContent = context.activity ? 'after' : 'for';
    leadLine.append(leadWord);
    container.append(leadLine);

    const rowsArea = document.createElement('div');
    container.append(rowsArea);

    if (context.activity) {
      const events = tag.events ?? [];
      if (events.length === 0) {
        this.appendEventRow(rowsArea, null);
      } else {
        for (const eventText of events) {
          this.appendEventRow(rowsArea, eventText);
        }
      }
    } else {
      editorSerial += 1;
      this.datalistId = `stroke-tag-params-${editorSerial}`;
      const datalist = document.createElement('datalist');
      datalist.id = this.datalistId;
      for (const param of context.params) {
        const option = document.createElement('option');
        option.value = param;
        datalist.append(option);
      }
      container.append(datalist);
      const givens = tag.givens ?? [];
      if (givens.length === 0) {
        const seedName = context.params[0];
        this.appendGivenRow(
          rowsArea,
          seedName === undefined
            ? {value: ''}
            : {name: seedName, value: ''},
        );
      } else {
        for (const given of givens) {
          this.appendGivenRow(rowsArea, given);
        }
      }
    }

    const addRow = document.createElement('button');
    addRow.type = 'button';
    addRow.className = 'stroke-tag-add-row';
    addRow.textContent = context.activity
      ? 'Add another event'
      : 'Add another input';
    addRow.addEventListener('click', () => {
      if (this.editorActivity) {
        this.appendEventRow(rowsArea, null);
      } else {
        const nextName = this.editorParams[this.givenRows.length];
        this.appendGivenRow(
          rowsArea,
          nextName === undefined
            ? {value: ''}
            : {name: nextName, value: ''},
        );
      }
      this.refreshEditorHeight();
    });
    container.append(addRow);

    const answerLine = document.createElement('div');
    answerLine.className = 'stroke-tag-sentence';
    const arrowWord = document.createElement('span');
    arrowWord.className = 'stroke-tag-arrow-word';
    arrowWord.textContent = '→ ';
    this.answerControl = this.buildAnswerControl(
      context.answerKind,
      tag.expected,
    );
    answerLine.append(arrowWord, this.answerControl);
    container.append(answerLine);

    const hint = document.createElement('div');
    hint.className = 'stroke-tag-hint';
    hint.textContent = context.activity
      ? 'Events happen in order, from the start. Empty rows are left out.'
      : 'Empty input rows are left out. Leave them all empty to tag the block’s own answer.';
    container.append(hint);

    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'stroke-tag-done';
    done.textContent = 'Done';
    done.addEventListener('click', () => {
      const expected = (this.answerControl?.value ?? '').trim();
      if (this.editorActivity) {
        this.host.rowEdited(this.rowIndex, {
          events: this.collectEvents(),
          expected,
          readable: true,
        });
      } else {
        const givens = this.collectGivens();
        this.host.rowEdited(
          this.rowIndex,
          givens.length === 0
            ? {expected, readable: true}
            : {givens, expected, readable: true},
        );
      }
    });
    container.append(done);
    editorObject.appendChild(container);
    this.refreshEditorHeight();
  }

  // One given's editor row: the name blank (completing from
  // the editor's datalist of parameter names), the value
  // blank, and the remove that takes the row out.
  private appendGivenRow(area: HTMLDivElement, given: StoredGiven): void {
    const row = document.createElement('div');
    row.className = 'stroke-tag-given-row';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'stroke-tag-name';
    nameInput.size = 6;
    nameInput.setAttribute('list', this.datalistId);
    nameInput.value = given.name ?? '';
    const equals = document.createElement('span');
    equals.textContent = ' = ';
    const valueInput = document.createElement('input');
    valueInput.type = 'text';
    valueInput.className = 'stroke-tag-given';
    valueInput.size = 7;
    valueInput.value = given.value;
    const remove = this.editorRowRemove(() => {
      this.givenRows = this.givenRows.filter(
        (controls) => controls.row !== row,
      );
      row.remove();
      this.refreshEditorHeight();
    });
    row.append(nameInput, equals, valueInput, remove);
    area.append(row);
    this.givenRows.push({row, nameInput, valueInput});
  }

  // One event's editor row: the kind blank and its numbers -
  // a tick's seconds, a click's two coordinates, the second
  // standing hidden for a tick. An event whose stored text
  // does not split into its parts rides as one read-only
  // blank holding the text itself, carried through the edit
  // untouched.
  private appendEventRow(
    area: HTMLDivElement,
    eventText: string | null,
  ): void {
    const row = document.createElement('div');
    row.className = 'stroke-tag-event-row';
    const parts = eventText === null ? null : splitEventText(eventText);
    if (eventText !== null && parts === null) {
      const rawInput = document.createElement('input');
      rawInput.type = 'text';
      rawInput.className = 'stroke-tag-event-raw';
      rawInput.size = 16;
      rawInput.value = eventText;
      rawInput.readOnly = true;
      const remove = this.editorRowRemove(() => {
        this.eventRows = this.eventRows.filter(
          (controls) => controls.row !== row,
        );
        row.remove();
        this.refreshEditorHeight();
      });
      row.append(rawInput, remove);
      area.append(row);
      this.eventRows.push({
        row,
        kindSelect: null,
        firstInput: rawInput,
        secondInput: null,
        rawText: eventText,
      });
      return;
    }
    const kindSelect = document.createElement('select');
    kindSelect.className = 'stroke-tag-event-kind';
    for (const kind of ['tick', 'click']) {
      const option = document.createElement('option');
      option.value = kind;
      option.textContent = kind;
      kindSelect.append(option);
    }
    kindSelect.value = parts?.[0] === 'click' ? 'click' : 'tick';
    const firstInput = document.createElement('input');
    firstInput.type = 'text';
    firstInput.className = 'stroke-tag-event-number';
    firstInput.size = 5;
    firstInput.value = parts?.[1] ?? '';
    const secondInput = document.createElement('input');
    secondInput.type = 'text';
    secondInput.className = 'stroke-tag-event-number';
    secondInput.size = 5;
    secondInput.value = parts?.[2] ?? '';
    const syncKind = (): void => {
      secondInput.style.display =
        kindSelect.value === 'click' ? '' : 'none';
    };
    kindSelect.addEventListener('change', syncKind);
    syncKind();
    const remove = this.editorRowRemove(() => {
      this.eventRows = this.eventRows.filter(
        (controls) => controls.row !== row,
      );
      row.remove();
      this.refreshEditorHeight();
    });
    row.append(kindSelect, firstInput, secondInput, remove);
    area.append(row);
    this.eventRows.push({row, kindSelect, firstInput, secondInput});
  }

  // A row's remove button, in the editor's quiet furniture.
  private editorRowRemove(onRemove: () => void): HTMLButtonElement {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'stroke-tag-row-remove';
    remove.textContent = '✕';
    remove.addEventListener('click', onRemove);
    return remove;
  }

  // The answer blank, adapted to the kind of answer the
  // check met: a select of the two booleans for a boolean, a
  // select over the named colors for a color, a plain input
  // for every other kind and for no kind at all - and the
  // plain input whenever the claimed answer fits no select,
  // so the adaptation never swallows the learner's words.
  private buildAnswerControl(
    kind: TagAnswerKindName | null,
    expected: string,
  ): HTMLInputElement | HTMLSelectElement {
    const options =
      kind === 'boolean'
        ? ['', 'true', 'false']
        : kind === 'color'
          ? ['', ...TAG_COLOR_NAMES]
          : null;
    if (
      options !== null &&
      (expected === '' || options.includes(expected))
    ) {
      const select = document.createElement('select');
      select.className = 'stroke-tag-expected';
      for (const optionText of options) {
        const option = document.createElement('option');
        option.value = optionText;
        option.textContent = optionText;
        select.append(option);
      }
      select.value = expected;
      return select;
    }
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'stroke-tag-expected';
    input.size = 7;
    input.value = expected;
    return input;
  }

  // The givens the editor's rows state, in order: a row
  // whose value blank is empty states nothing and is left
  // out; a name left empty is no name.
  private collectGivens(): StoredGiven[] {
    const givens: StoredGiven[] = [];
    for (const controls of this.givenRows) {
      const value = controls.valueInput.value.trim();
      if (value === '') continue;
      const name = controls.nameInput.value.trim();
      givens.push(name === '' ? {value} : {name, value});
    }
    return givens;
  }

  // The script the editor's rows state, in order: a tick
  // with its seconds, a click with both coordinates; a row
  // missing a number it needs states nothing and is left
  // out; a raw row states its text as it rode in.
  private collectEvents(): string[] {
    const events: string[] = [];
    for (const controls of this.eventRows) {
      if (controls.rawText !== undefined) {
        events.push(controls.rawText);
        continue;
      }
      const first = controls.firstInput.value.trim();
      if (controls.kindSelect?.value === 'click') {
        const second = (controls.secondInput?.value ?? '').trim();
        if (first !== '' && second !== '') {
          events.push(`click ${first} ${second}`);
        }
      } else if (first !== '') {
        events.push(`tick ${first}`);
      }
    }
    return events;
  }

  // The editor's height, restated on the foreign object and
  // in the sheet's layout: the editor stands as tall as
  // what it holds, measured from the form itself - a
  // platform whose words stand taller than any estimate
  // (a wrapped hint, a larger font) grows the frame with
  // the words, so the form's tail, the Done button, is
  // never clipped at the frame's edge. A page that cannot
  // measure - a headless DOM, whose measurements are
  // stubs - falls back to the estimate from its rows'
  // count.
  private refreshEditorHeight(): void {
    const rows = this.editorActivity
      ? this.eventRows.length
      : this.givenRows.length;
    const measured = this.editorContainer?.scrollHeight ?? 0;
    this.editorHeight =
      measured > 0
        ? measured
        : EDITOR_BASE_HEIGHT + rows * EDITOR_ROW_HEIGHT;
    this.editorObject?.setAttribute('height', String(this.editorHeight));
    this.host.rowLayoutChanged();
  }

  // A text element's width, measured, with the character
  // estimate behind it: a headless DOM's measurements are
  // stubs, and the sheet must still be a sane size there.
  private measuredWidth(element: SVGTextElement, text: string): number {
    if (text === '') return 0;
    let measured = 0;
    try {
      measured = element.getComputedTextLength();
    } catch {
      measured = 0;
    }
    return Math.max(measured, text.length * 6.5);
  }
}

// Split an event's stored text into its word and its
// numbers, for the editor's blanks: "tick 2" and
// "click 30 20" are the whole grammar at the size the
// carrier reads it. Anything else does not split, and rides
// through an edit as raw text, the core judging it as ever.
function splitEventText(text: string): string[] | null {
  const parts = text.split(' ').filter((part) => part !== '');
  if (parts[0] === 'tick' && parts.length === 2) return parts;
  if (parts[0] === 'click' && parts.length === 3) return parts;
  return null;
}
