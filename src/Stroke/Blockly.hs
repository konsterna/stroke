-- | Reading a Blockly workspace as a Stroke program.
--
-- The functional concept this module demonstrates is "parse, don't
-- validate" at a system boundary. A Blockly workspace arrives as
-- JSON - untrusted, loosely shaped, written by a JavaScript
-- library - and leaves this module as a 'Stroke.Ast.Expr', a value
-- the rest of the core can trust completely. Every way the JSON
-- can fail to be a program is a constructor of 'BlocklyError',
-- returned in an 'Either'; nothing here throws, guesses, or
-- repairs silently.
--
-- The workspace is a view, not a model (ADR 0004): Blockly's
-- serialization is never the project format. This module reads
-- exactly the block types the editor defines - literals (number,
-- text, boolean), the four arithmetic operations, comparisons,
-- boolean logic and negation, @if@, @let@, references to bound
-- names, list literals, a function mapped over a list, the items
-- of a list a predicate keeps, a list folded to one value,
-- functions (lambda and application blocks), the picture
-- blocks (shapes - circle, rectangle, line, triangle, and text
-- - the empty picture, Memo, overlay, color, and the three
-- transforms), the sound blocks (a note, a rest, the two
-- compositions - sequence and together - and transposition),
-- and the chain blocks (ADR 0022, ADR 0023, ADR 0024):
-- containers whose rows this module folds from the left into
-- exactly the nested two-operand form - the over chain into
-- overlays, the sequence and together chains into Sound's two
-- compositions, the and and or chains into the logic forms -
-- so a chain adds no AST of its own,
-- matching what the evaluator supports -
-- and names any other block type in an 'UnsupportedBlock' error
-- rather than ignoring it. A
-- lambda block's parameter name is read with the same
-- strictness as a var block's name ('referenceNameField'): a
-- function whose input has no name could never use it.
module Stroke.Blockly
  ( BlocklyError (..)
  , parseWorkspace
  , parseWorkspaceJson
  ) where

import Data.Aeson (Value (..), eitherDecodeStrict)
import qualified Data.Aeson.Key as Key
import qualified Data.Aeson.KeyMap as KeyMap
import Data.ByteString (ByteString)
import Data.Char (digitToInt, isDigit)
import Data.List (sort)
import Data.Ratio ((%))
import Data.Scientific (Scientific, base10Exponent, coefficient)
import Data.Text (Text)
import qualified Data.Text as Text
import qualified Data.Vector as Vector
import Stroke.Ast (ArithOp (..), CompareOp (..), Expr (..), LogicOp (..))
import Stroke.Name (Name (..))
import Stroke.Picture (Color (..))

-- | Everything that can go wrong while reading a workspace, as
-- data: one constructor per refusal, each carrying exactly what a
-- learner (or an editor) needs to find the problem.
data BlocklyError
  = -- | The bytes were not JSON at all. Carries the decoder's
    -- explanation.
    MalformedJson Text
  | -- | The JSON was not shaped like a Blockly workspace.
    -- Carries a description of the part that was wrong.
    MalformedWorkspace Text
  | -- | The workspace held no blocks. A Stroke program is one
    -- expression, so an empty canvas is an error, not a program.
    EmptyWorkspace
  | -- | The workspace held more than one top-level block. A
    -- Stroke program is a single expression; carries the count.
    MultipleTopLevelBlocks Int
  | -- | A block whose type is outside the supported set. Carries
    -- the block's type, named exactly as Blockly reported it.
    UnsupportedBlock Text
  | -- | A block was missing a field it needs: the block type and
    -- the field name.
    MissingField Text Text
  | -- | A block was missing an input it needs: the block type and
    -- the input name.
    MissingInput Text Text
  | -- | A field was present but held the wrong kind of value (or,
    -- for a @let@ name, was empty): the block type and the field
    -- name.
    InvalidField Text Text
  deriving (Eq, Show)

-- | Parse a workspace from raw JSON bytes, as exported by
-- Blockly's serialization.
parseWorkspaceJson :: ByteString -> Either BlocklyError Expr
parseWorkspaceJson bytes = case eitherDecodeStrict bytes of
  Left message -> Left (MalformedJson (Text.pack message))
  Right value -> parseWorkspace value

-- | Parse a workspace from a decoded JSON value. The expected
-- shape is Blockly's own: an object whose @blocks@ object holds an
-- array of top-level blocks, of which a Stroke program has
-- exactly one. One wrinkle belongs to Blockly's serializer, not to
-- Stroke: it omits sections that hold nothing, so an empty
-- workspace serializes as the empty object @{}@ - an absent
-- @blocks@ entry means an empty workspace, not a malformed one.
parseWorkspace :: Value -> Either BlocklyError Expr
parseWorkspace value = case value of
  Object root -> case KeyMap.lookup "blocks" root of
    Nothing -> Left EmptyWorkspace
    Just (Object blocksObject) -> do
      blocksValue <- requireKey "the block array of a workspace" blocksObject "blocks"
      case blocksValue of
        Array blocks -> case Vector.toList blocks of
          [] -> Left EmptyWorkspace
          [single] -> parseBlock single
          several -> Left (MultipleTopLevelBlocks (length several))
        _ -> Left (MalformedWorkspace "the \"blocks\" entry of a workspace is not an array")
    Just _ -> Left (MalformedWorkspace "the \"blocks\" entry of a workspace is not an object")
  _ -> Left (MalformedWorkspace "a workspace is not a JSON object")

-- | Parse one block (and, recursively, the blocks in its inputs)
-- into an expression.
parseBlock :: Value -> Either BlocklyError Expr
parseBlock value = case value of
  Object block -> do
    blockType <- case KeyMap.lookup "type" block of
      Just (String text) -> Right text
      Just _ -> Left (MalformedWorkspace "a block's \"type\" is not a string")
      Nothing -> Left (MalformedWorkspace "a block has no \"type\"")
    case blockType of
      "stroke_number" -> NumberLit <$> numberField blockType block "NUM"
      "stroke_text" -> TextLit <$> textField blockType block "TEXT"
      "stroke_bool" -> BoolLit <$> boolField blockType block "BOOL"
      "stroke_add" -> arithmetic blockType block Add
      "stroke_subtract" -> arithmetic blockType block Subtract
      "stroke_multiply" -> arithmetic blockType block Multiply
      "stroke_divide" -> arithmetic blockType block Divide
      "stroke_compare" -> comparison blockType block
      "stroke_logic" -> logic blockType block
      "stroke_not" -> Not <$> inputExpr blockType block "A"
      "stroke_if" ->
        IfExpr
          <$> inputExpr blockType block "COND"
          <*> inputExpr blockType block "THEN"
          <*> inputExpr blockType block "ELSE"
      "stroke_let" ->
        Let
          <$> nameField blockType block "NAME"
          <*> inputExpr blockType block "VALUE"
          <*> inputExpr blockType block "BODY"
      "stroke_var" -> Var <$> referenceNameField blockType block "NAME"
      "stroke_lambda" ->
        Lambda
          <$> referenceNameField blockType block "PARAM"
          <*> inputExpr blockType block "BODY"
      "stroke_apply" -> application blockType block
      "stroke_list" -> listLiteral blockType block
      "stroke_map" -> mapping blockType block
      "stroke_filter" -> filtering blockType block
      "stroke_fold" -> folding blockType block
      "stroke_circle" -> CircleExpr <$> inputExpr blockType block "RADIUS"
      "stroke_rectangle" ->
        RectangleExpr
          <$> inputExpr blockType block "WIDTH"
          <*> inputExpr blockType block "HEIGHT"
      "stroke_line" ->
        LineExpr
          <$> inputExpr blockType block "X"
          <*> inputExpr blockType block "Y"
      "stroke_triangle" ->
        TriangleExpr
          <$> inputExpr blockType block "WIDTH"
          <*> inputExpr blockType block "HEIGHT"
      "stroke_text_picture" ->
        TextPictureExpr <$> inputExpr blockType block "TEXT"
      "stroke_blank" -> Right BlankExpr
      "stroke_memo" -> Right MemoExpr
      "stroke_overlay" ->
        OverlayExpr
          <$> inputExpr blockType block "FIRST"
          <*> inputExpr blockType block "SECOND"
      "stroke_named_color" -> NamedColorExpr <$> colorField blockType block "COLOR"
      "stroke_rgb" ->
        RgbExpr
          <$> inputExpr blockType block "RED"
          <*> inputExpr blockType block "GREEN"
          <*> inputExpr blockType block "BLUE"
      "stroke_color" ->
        ColorExpr
          <$> inputExpr blockType block "COLOR"
          <*> inputExpr blockType block "PIC"
      "stroke_move" ->
        MoveExpr
          <$> inputExpr blockType block "PIC"
          <*> inputExpr blockType block "DX"
          <*> inputExpr blockType block "DY"
      "stroke_rotate" ->
        RotateExpr
          <$> inputExpr blockType block "PIC"
          <*> inputExpr blockType block "DEGREES"
      "stroke_scale" ->
        ScaleExpr
          <$> inputExpr blockType block "PIC"
          <*> inputExpr blockType block "FACTOR"
      "stroke_note" ->
        NoteExpr
          <$> inputExpr blockType block "PITCH"
          <*> inputExpr blockType block "BEATS"
      "stroke_rest" -> RestExpr <$> inputExpr blockType block "BEATS"
      "stroke_sequence" ->
        SequenceExpr
          <$> inputExpr blockType block "FIRST"
          <*> inputExpr blockType block "SECOND"
      "stroke_together" ->
        TogetherExpr
          <$> inputExpr blockType block "FIRST"
          <*> inputExpr blockType block "SECOND"
      "stroke_transpose" ->
        TransposeExpr
          <$> inputExpr blockType block "SOUND"
          <*> inputExpr blockType block "SEMITONES"
      "stroke_over_chain" -> chain blockType block OverlayExpr
      "stroke_sequence_chain" -> chain blockType block SequenceExpr
      "stroke_together_chain" -> chain blockType block TogetherExpr
      "stroke_and_chain" -> chain blockType block (Logic And)
      "stroke_or_chain" -> chain blockType block (Logic Or)
      unsupported -> Left (UnsupportedBlock unsupported)
  _ -> Left (MalformedWorkspace "a block is not a JSON object")

-- | An arithmetic block: two inputs, @A@ and @B@, and an operator
-- chosen by the block type.
arithmetic :: Text -> KeyMap.KeyMap Value -> ArithOp -> Either BlocklyError Expr
arithmetic blockType block op =
  Arith op
    <$> inputExpr blockType block "A"
    <*> inputExpr blockType block "B"

-- | A comparison block: two inputs, @A@ and @B@, and an operator
-- chosen by a dropdown field. The inputs carry no kind
-- restriction here; comparing values that cannot be compared is
-- the evaluator's refusal to name, not the parser's.
comparison :: Text -> KeyMap.KeyMap Value -> Either BlocklyError Expr
comparison blockType block =
  Compare
    <$> compareOpField blockType block "OP"
    <*> inputExpr blockType block "A"
    <*> inputExpr blockType block "B"

-- | A logic block: two inputs, @A@ and @B@, and an operator
-- chosen by a dropdown field, exactly as a comparison block is
-- read. Whether the right input is ever evaluated is the
-- evaluator's short-circuit decision, not the parser's: parsing
-- always reads both sides of the program as written.
logic :: Text -> KeyMap.KeyMap Value -> Either BlocklyError Expr
logic blockType block =
  Logic
    <$> logicOpField blockType block "OP"
    <*> inputExpr blockType block "A"
    <*> inputExpr blockType block "B"

-- | An application block: a function input, @FUN@, and the
-- input it is called with, @ARG@. Which values may sit in @FUN@
-- is the block's own connection check in the editor and the
-- evaluator's refusal at run time; the parser only reads the
-- program as written, like everywhere else in this module.
application :: Text -> KeyMap.KeyMap Value -> Either BlocklyError Expr
application blockType block =
  Apply
    <$> inputExpr blockType block "FUN"
    <*> inputExpr blockType block "ARG"

-- | A map block: a function input, @FUN@, and the list it is
-- mapped over, @LIST@. As with the application block, which
-- values may sit in @FUN@ is the editor's connection check and
-- the evaluator's refusal, and what may sit in @LIST@ likewise;
-- the parser only reads the program as written.
mapping :: Text -> KeyMap.KeyMap Value -> Either BlocklyError Expr
mapping blockType block =
  MapExpr
    <$> inputExpr blockType block "FUN"
    <*> inputExpr blockType block "LIST"

-- | A filter block: a predicate input, @FUN@, and the list it
-- filters, @LIST@. The predicate is a function like any other -
-- the editor's connection check asks for one, and the evaluator
-- refuses, by name, a predicate whose answers are not booleans;
-- the parser only reads the program as written, as everywhere
-- else in this module.
filtering :: Text -> KeyMap.KeyMap Value -> Either BlocklyError Expr
filtering blockType block =
  FilterExpr
    <$> inputExpr blockType block "FUN"
    <*> inputExpr blockType block "LIST"

-- | A fold block: a step input, @FUN@, the value it starts
-- from, @START@, and the list it folds, @LIST@ - read in the
-- order the core's 'FoldExpr' takes them (step, initial, list),
-- which is not the order the block's label names them in. The
-- step is a curried two-argument function, as the evaluator's
-- left fold applies it; the parser only reads the program as
-- written.
folding :: Text -> KeyMap.KeyMap Value -> Either BlocklyError Expr
folding blockType block =
  FoldExpr
    <$> inputExpr blockType block "FUN"
    <*> inputExpr blockType block "START"
    <*> inputExpr blockType block "LIST"

-- | A list block: however many item inputs it carries, read in
-- item order. The block's saved state records the item count,
-- but the parser does not need it: the items are the inputs, and
-- a list whose items were all removed in the gear dialog has no
-- inputs at all - the empty list, a value rather than a refusal.
listLiteral :: Text -> KeyMap.KeyMap Value -> Either BlocklyError Expr
listLiteral blockType block =
  ListLit <$> indexedInputExprs blockType block "ITEM"

-- | A chain block (ADR 0022, ADR 0023, ADR 0024): a container
-- whose rows are read in row order and folded from the left
-- into the two-operand form the caller names - a chain of
-- @a@, @b@, @c@ under @over@ is 'OverlayExpr' applied as
-- @(a over b) over c@, the sequence and together chains
-- expand the same way into 'SequenceExpr' and 'TogetherExpr',
-- and the and and or chains into the 'Logic' forms - whose
-- left-nested expansion is what keeps the logic short
-- circuit: the deciding row is the fold's leftmost operand,
-- exactly where the binary form decides.
-- A chain is sugar with no AST of its own; its expansion is
-- the binary form, so the evaluator never learns that chains
-- exist. A chain is a fold over at least two rows: fewer rows
-- names no application of its combinator at all, so a chain
-- with no rows, or one, is refused as missing the row that
-- would complete it - unlike the list above, whose empty case
-- is a value.
chain ::
  Text ->
  KeyMap.KeyMap Value ->
  (Expr -> Expr -> Expr) ->
  Either BlocklyError Expr
chain blockType block combine = do
  operands <- indexedInputExprs blockType block "ROW"
  case operands of
    [] -> Left (MissingInput blockType (indexedInputName "ROW" 0))
    [_] -> Left (MissingInput blockType (indexedInputName "ROW" 1))
    first : rest -> Right (foldl' combine first rest)

-- | The expressions held by a block's indexed inputs - the
-- inputs whose names are a prefix and a number, @ITEM0@,
-- @ITEM1@, ... for a list, @ROW0@, @ROW1@, ... for a chain -
-- read in index order. The block's saved state records the
-- count, but the parser does not need it: the rows are the
-- inputs. Inputs that are not indexed by the prefix (the editor
-- never makes one) are ignored, exactly as the other block
-- readers pass over inputs they do not know.
indexedInputExprs ::
  Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError [Expr]
indexedInputExprs blockType block prefix = case KeyMap.lookup "inputs" block of
  Nothing -> Right []
  Just (Object inputs) -> do
    let indices =
          sort
            [ index
            | key <- KeyMap.keys inputs
            , Just index <- [indexedInputIndex prefix (Key.toText key)]
            ]
    traverse
      (inputExpr blockType block . indexedInputName prefix)
      indices
  Just _ -> Left (MalformedWorkspace "a block's \"inputs\" is not an object")

-- | The name of an indexed input at an index: the prefix and
-- the number - @ITEM0@, @ITEM1@, and so on for a list's items,
-- @ROW0@, @ROW1@, and so on for a chain's rows - the names the
-- editor gives them.
indexedInputName :: Text -> Int -> Text
indexedInputName prefix index = prefix <> Text.pack (show index)

-- | The index of an indexed input's name, if the name is one:
-- the mirror of 'indexedInputName'. Read structurally - the
-- prefix, then nothing but digits - rather than by pattern, and
-- with no partial reads: a name that is not an indexed input is
-- 'Nothing', never an error.
indexedInputIndex :: Text -> Text -> Maybe Int
indexedInputIndex prefix name = do
  digits <- Text.stripPrefix prefix name
  if Text.null digits || not (Text.all isDigit digits)
    then Nothing
    else
      Just
        ( Text.foldl'
            (\total digit -> total * 10 + digitToInt digit)
            0
            digits
        )

-- | The expression held by one named input of a block. Blockly
-- connects an input either to a real block or to a shadow block
-- (its way of showing a default value); both are programs, so
-- both are read the same way.
inputExpr :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError Expr
inputExpr blockType block inputName = do
  inputs <- case KeyMap.lookup "inputs" block of
    Just (Object inputs) -> Right inputs
    Just _ -> Left (MalformedWorkspace "a block's \"inputs\" is not an object")
    Nothing -> Left (MissingInput blockType inputName)
  connection <- case KeyMap.lookup (Key.fromText inputName) inputs of
    Just (Object connection) -> Right connection
    Just _ -> Left (MalformedWorkspace "an input connection is not an object")
    Nothing -> Left (MissingInput blockType inputName)
  case KeyMap.lookup "block" connection of
    Just child -> parseBlock child
    Nothing -> case KeyMap.lookup "shadow" connection of
      Just child -> parseBlock child
      Nothing -> Left (MissingInput blockType inputName)

-- | The numeric value of a field, converted to an exact rational:
-- a child who types 1.5 gets @3 % 2@, never a floating-point
-- approximation, because Stroke numbers are exact (see
-- 'Stroke.Ast.Expr').
numberField :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError Rational
numberField blockType block fieldName = do
  field <- fieldValue blockType block fieldName
  case field of
    Number scientific -> Right (scientificToRational scientific)
    _ -> Left (InvalidField blockType fieldName)

-- | The text value of a field.
textField :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError Text
textField blockType block fieldName = do
  field <- fieldValue blockType block fieldName
  case field of
    String text -> Right text
    _ -> Left (InvalidField blockType fieldName)

-- | The boolean value of a dropdown field. Blockly serializes a
-- dropdown choice as the string the block definition paired with
-- the visible label; the boolean block's definition pairs @true@
-- with @"TRUE"@ and @false@ with @"FALSE"@. Anything else - a
-- different string, or a field that is not a string at all - is
-- an invalid field, never a guess.
boolField :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError Bool
boolField blockType block fieldName = do
  field <- fieldValue blockType block fieldName
  case field of
    String "TRUE" -> Right True
    String "FALSE" -> Right False
    _ -> Left (InvalidField blockType fieldName)

-- | The operator of a comparison block's dropdown field. As
-- with the boolean block, Blockly serializes the value the
-- definition paired with the visible label: @"EQ"@ for @=@,
-- @"NE"@ for @≠@, @"LT"@ for @<@, @"LE"@ for @≤@, @"GT"@ for @>@,
-- @"GE"@ for @≥@. Anything else - a different string, or a field
-- that is not a string at all - is an invalid field, never a
-- guess.
compareOpField :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError CompareOp
compareOpField blockType block fieldName = do
  field <- fieldValue blockType block fieldName
  case field of
    String "EQ" -> Right EqualTo
    String "NE" -> Right NotEqualTo
    String "LT" -> Right LessThan
    String "LE" -> Right LessThanOrEqual
    String "GT" -> Right GreaterThan
    String "GE" -> Right GreaterThanOrEqual
    _ -> Left (InvalidField blockType fieldName)

-- | The operator of a logic block's dropdown field, read the
-- same way as the comparison operator: the definition pairs
-- @and@ with @"AND"@ and @or@ with @"OR"@, and anything else -
-- a different string, or a field that is not a string at all -
-- is an invalid field, never a guess.
logicOpField :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError LogicOp
logicOpField blockType block fieldName = do
  field <- fieldValue blockType block fieldName
  case field of
    String "AND" -> Right And
    String "OR" -> Right Or
    _ -> Left (InvalidField blockType fieldName)

-- | The color of a named-color block's dropdown field, read
-- the same way as the other dropdowns: the definition pairs
-- each palette name with the same name in capitals (@"RED"@
-- for red, @"TEAL"@ for teal), and the parser accepts exactly
-- the palette of 'Stroke.Picture.Color' - a name outside it,
-- or a field that is not a string at all, is an invalid field,
-- never a guess.
colorField :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError Color
colorField blockType block fieldName = do
  field <- fieldValue blockType block fieldName
  case field of
    String "RED" -> Right Red
    String "ORANGE" -> Right Orange
    String "YELLOW" -> Right Yellow
    String "GREEN" -> Right Green
    String "BLUE" -> Right Blue
    String "PURPLE" -> Right Purple
    String "PINK" -> Right Pink
    String "BROWN" -> Right Brown
    String "BLACK" -> Right Black
    String "WHITE" -> Right White
    String "TEAL" -> Right Teal
    _ -> Left (InvalidField blockType fieldName)

-- | The binding name of a @let@ block: a text field that may not
-- be empty, because a binding with no name could never be
-- referenced.
nameField :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError Name
nameField blockType block fieldName = do
  text <- textField blockType block fieldName
  if Text.null text
    then Left (InvalidField blockType fieldName)
    else Right (Name text)

-- | The name a var block refers to: a text field that may not
-- be blank - empty, or nothing but whitespace - because a blank
-- name could never be bound by a @let@, so it could only ever be
-- a mistake. ('nameField' is the binding side of the same idea;
-- a reference is read more strictly because a learner who types
-- spaces has written no name at all.)
referenceNameField :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError Name
referenceNameField blockType block fieldName = do
  text <- textField blockType block fieldName
  if Text.null (Text.strip text)
    then Left (InvalidField blockType fieldName)
    else Right (Name text)

-- | The raw JSON value of one named field of a block.
fieldValue :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError Value
fieldValue blockType block fieldName = do
  fields <- case KeyMap.lookup "fields" block of
    Just (Object fields) -> Right fields
    Just _ -> Left (MalformedWorkspace "a block's \"fields\" is not an object")
    Nothing -> Left (MissingField blockType fieldName)
  case KeyMap.lookup (Key.fromText fieldName) fields of
    Just field -> Right field
    Nothing -> Left (MissingField blockType fieldName)

-- | Look up a key that a workspace must have, or describe the
-- malformed shape.
requireKey :: Text -> KeyMap.KeyMap Value -> Text -> Either BlocklyError Value
requireKey what object key = case KeyMap.lookup (Key.fromText key) object of
  Just value -> Right value
  Nothing -> Left (MalformedWorkspace ("missing " <> what))

-- | Convert a JSON number to an exact rational. A 'Scientific' is
-- a coefficient times a power of ten; both directions of the
-- exponent have an exact rational form, built here directly
-- rather than through any floating-point detour.
scientificToRational :: Scientific -> Rational
scientificToRational scientific
  | powerOfTen >= 0 = fromInteger (coefficient scientific * 10 ^ powerOfTen)
  | otherwise = coefficient scientific % (10 ^ negate powerOfTen)
  where
    powerOfTen = base10Exponent scientific
