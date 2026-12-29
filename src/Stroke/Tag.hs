-- | Tags: claims tied to blocks, and checking them.
--
-- The functional concept this module demonstrates is a claim
-- treated as data and discharged by evaluation. A tag is a
-- small statement a learner ties to a block - "the answer is
-- 6", or, on a function, "for 3, the answer is 6" - and the
-- editor checks it the only honest way there is: by running
-- the program. A tag is never part of the program (ADR 0027):
-- it lives in the block's own serialization data, the
-- workspace parser reads past it untouched, and a workspace
-- with tags parses to exactly the program it parses to
-- without them. What this module owns is the tag itself: the
-- literals a claim is stated in, the reading of a block's
-- stored tag list (with a named refusal for every way it can
-- fail to read - a corrupt tag is reported, never a crash),
-- the finding of tagged blocks in a workspace, and the check,
-- whose three outcomes are the whole vocabulary a tag's face
-- needs: it holds, it does not hold and the real answer is
-- named, or it cannot be checked and the reason is named.
--
-- The second form of tags (ADR 0027, amended) widens what a
-- claim can say without changing what a tag is. An example
-- tag may give several arguments, named, applied one at a
-- time through the currying; a color may be claimed by its
-- name, a color being a value with a name and an equality;
-- and a tag on an activity frame claims what a run's model
-- becomes after a short script of events, checked by running
-- the activity the way the runner runs it.
module Stroke.Tag
  ( Literal (..)
  , Given (..)
  , Tag (..)
  , TagError (..)
  , TagBlindness (..)
  , TagOutcome (..)
  , BlockTags (..)
  , parseLiteral
  , parseEvent
  , literalValue
  , tagExpected
  , parseTagData
  , checkTag
  , checkActivityTag
  , checkBlockTag
  , checkFrameTag
  , parameterNames
  , workspaceTags
  ) where

import Data.Aeson (eitherDecodeStrict)
import qualified Data.Aeson as Aeson
import qualified Data.Aeson.Key as Key
import qualified Data.Aeson.KeyMap as KeyMap
import Data.Char (isDigit, isLetter)
import Data.Ratio (denominator, numerator, (%))
import Data.Text (Text)
import qualified Data.Text as Text
import Data.Text.Encoding (encodeUtf8)
import qualified Data.Vector as Vector
import Stroke.Ast (Expr (..))
import Stroke.Blockly (BlocklyError, parseBlock)
import Stroke.Eval (EvalError, applyValue, eval)
import Stroke.Event (Event (..), stepsPerSecond, tickAtStep)
import Stroke.Name (Name (..))
import Stroke.Picture (Color (..))
import Stroke.Program (Program, runProgram)
import Stroke.Value (Value (..), ValueKind, kindOf)

-- | A literal: a value written in the small written form a
-- tag's claim is stated in. The forms are the ones a learner
-- can write plainly in a tag's editor - a number, a text in
-- quotes, a boolean, a color by its name, a list of
-- literals - and no others: a picture or a sound has no
-- written form here, which is why a tag cannot claim one (a
-- later form of tag, named in ADR 0027, may teach it one).
-- A color has one because a color is a value with a finite
-- palette of names and an equality: the name is the whole
-- written form, the way the console names the value.
data Literal
  = LitNumber Rational
  | LitText Text
  | LitBool Bool
  | LitColor Color
  | LitList [Literal]
  deriving (Eq, Show)

-- | The value a literal names: the reading every check is
-- made against. A literal is a value in written clothing;
-- this is the clothing removed.
literalValue :: Literal -> Value
literalValue literal = case literal of
  LitNumber number -> VNumber number
  LitText text -> VText text
  LitBool bool -> VBool bool
  LitColor color -> VColor color
  LitList literals -> VList (map literalValue literals)

-- | One argument an example tag gives its function: the
-- value it passes, and the name it was stored under, if it
-- was stored under one. The name is for reading and for the
-- editor's completion - it says which parameter the learner
-- meant - and never for checking: a call is positional, so
-- the check applies the givens in their order whatever their
-- names say, and a name the function has since outgrown
-- changes nothing but the row's wording, which is the
-- shell's business (it shows the function's current names,
-- ADR 0027). A given stored by the first form of tags - one
-- unnamed @given@ text - reads as a given with no name.
data Given = Given
  { -- | The name the given was stored under, if any.
    givenName :: Maybe Name
  , -- | The argument's value, as a literal.
    givenValue :: Literal
  }
  deriving (Eq, Show)

-- | A tag: one claim tied to one block, in one of its three
-- forms. A value tag claims what the block's expression
-- answers. An example tag claims what the block's function
-- answers for the arguments it gives, applied in order
-- through the currying - one example is one call, and a
-- function earns several tags the way it earns several
-- examples. An activity tag, which stands on an activity
-- frame and nowhere else, claims what the run's model
-- becomes after its script of events, starting from the
-- frame's own init - a value tag on a frame is the same
-- claim with an empty script.
data Tag
  = -- | A claim about a block's own answer.
    ValueTag Literal
  | -- | A claim about a function's answer for its givens.
    ExampleTag [Given] Literal
  | -- | A claim about a run's model after a script of
    -- events.
    ActivityTag [Event] Literal
  deriving (Eq, Show)

-- | The answer a tag claims, whichever form it takes: the
-- one part every claim has.
tagExpected :: Tag -> Literal
tagExpected tag = case tag of
  ValueTag expected -> expected
  ExampleTag _ expected -> expected
  ActivityTag _ expected -> expected

-- | The givens an example tag gives, in their order: a
-- value tag and an activity tag give none.
tagGivens :: Tag -> [Given]
tagGivens tag = case tag of
  ValueTag _ -> []
  ExampleTag givens _ -> givens
  ActivityTag _ _ -> []

-- | Everything that can go wrong while reading a block's
-- stored tags, as data: one constructor per refusal, each
-- carrying what a learner (or an editor) needs. A stored tag
-- list is untrusted in the same way a workspace is - it may
-- have been written by hand, or by an older editor - so it
-- is parsed, never validated after the fact.
data TagError
  = -- | The stored text was not JSON at all. Carries the
    -- decoder's explanation, or the reader's own words for a
    -- shape that decoded but could not be a tag list.
    MalformedTagData Text
  | -- | The stored text was JSON, but not the tag envelope:
    -- no @strokeTags@ entry, so whatever it is, it is not a
    -- tag list this reader wrote.
    NotTagData
  | -- | One entry of the list was not a tag: not an object,
    -- an object claiming two forms at once, or an object
    -- whose parts (the expected answer, a given, a script)
    -- are missing or not of their written kinds at all.
    MalformedTagEntry
  | -- | A literal in an entry did not read in the literal
    -- grammar. Carries the text that did not read.
    UnreadableLiteral Text
  | -- | An event in an activity tag's script did not read
    -- in the event grammar. Carries the text that did not
    -- read.
    UnreadableEvent Text
  deriving (Eq, Show)

-- | Why a tag cannot be checked, as data: the check's third
-- outcome needs its reasons named, because a tag that cannot
-- be checked is a fact to show a learner, not a failure to
-- hide. Each constructor is one reason, carrying the refusal
-- or the kind that caused it.
data TagBlindness
  = -- | The block's own subtree did not parse: the block is
    -- unfinished, or holds something the language does not
    -- read as an expression. Carries the parser's refusal.
    ProgramUnreadable BlocklyError
  | -- | The program, or the tag's call of it, refused to
    -- evaluate. Carries the evaluator's refusal.
    ProgramRefused EvalError
  | -- | The answer is of a kind a tag cannot claim: a
    -- picture, a sound, a function, an event. The claim
    -- forms for those are a later form of tag (ADR 0027).
    -- Carries the answer's kind.
    UncheckableAnswer ValueKind
  | -- | An example tag gave an input to a block whose answer
    -- is not a function - at the first given, or partway
    -- through several, where the calls ran out of function.
    -- Carries the answer's kind at that point.
    GivenToNonFunction ValueKind
  | -- | An example tag stands on an activity frame: a frame
    -- takes events, not an input, so the claim's form does
    -- not fit the block it stands on.
    GivenToActivity
  | -- | An activity tag stands on a block that is not an
    -- activity frame: the claim gives events to something
    -- that has no run for them to happen in.
    EventsOnNonActivity
  | -- | A tick in an activity tag's script does not land on
    -- a whole number of the clock's steps - the clock ticks
    -- in fixed steps of a thirtieth of a second, and a run
    -- can only be delivered in those. Carries the tick's
    -- seconds.
    TickOffTheStep Rational
  | -- | The tag itself did not read. Carries the reading's
    -- refusal.
    TagUnreadable TagError
  deriving (Eq, Show)

-- | The outcome of checking one tag: the whole vocabulary of
-- a tag's face. A tag that does not hold is not an error -
-- it is a claim the program has outgrown, or a claim that
-- was wrong - so the outcome carries the real answer, to be
-- shown beside the claim; and a tag that cannot be checked
-- carries its reason, for the same showing.
data TagOutcome
  = -- | The program answers as the tag claims.
    Holds
  | -- | The program answers otherwise. Carries the real
    -- answer.
    DoesNotHold Value
  | -- | The check could not be made. Carries the reason.
    CannotCheck TagBlindness
  deriving (Eq, Show)

-- | Read one literal from its written form: the grammar is
-- the five forms of 'Literal' and nothing else - a number
-- (whole, decimal, or a fraction, all exact, as every Stroke
-- number is), a text in double quotes (a quote or a backslash
-- inside it is escaped with a backslash, as is a newline), a
-- boolean, a color by its name, or a list of literals between
-- square brackets, separated by commas. Spaces around a
-- literal, and around a list's commas, are ignored. Anything
-- else - a bare word that is no boolean and no color, an
-- unterminated text, a fraction over zero, a second point in
-- a number - does not read, and the refusal names the whole
-- text that was offered, because that text is what the
-- learner wrote and must fix.
parseLiteral :: Text -> Either TagError Literal
parseLiteral offered = case readLiteral offered of
  Just (literal, rest)
    | Text.null (skipSpaces rest) -> Right literal
  _ -> Left (UnreadableLiteral offered)

-- | Read one literal from the front of a text, answering the
-- literal and the text that follows it: the one walk the
-- grammar is stated as, each form tried by its first
-- character. A form that starts but does not finish is no
-- literal at all - the reader never guesses a half of one.
readLiteral :: Text -> Maybe (Literal, Text)
readLiteral text = case Text.uncons (skipSpaces text) of
  Nothing -> Nothing
  Just ('"', rest) -> do
    (contents, after) <- readTextLiteral rest []
    pure (LitText contents, after)
  Just ('[', rest) -> do
    (literals, after) <- readListLiteral rest
    pure (LitList literals, after)
  Just (first, _)
    | isDigit first || first == '-' -> do
        (number, after) <- readNumberLiteral (skipSpaces text)
        pure (LitNumber number, after)
    | isLetter first -> readWordLiteral (skipSpaces text)
    | otherwise -> Nothing

-- | A literal that is written as a word: the two booleans,
-- and the palette's colors by name. The word is read whole -
-- the longest run of letters - so a word that merely starts
-- like one of these ("trueish", "Redwood") is none of them,
-- and a color's written form is the name the console calls
-- the color, capitalised as the value's own name is: the
-- word a claim is stated in is the word its verdict answers
-- in, because the shell words both from the same value.
readWordLiteral :: Text -> Maybe (Literal, Text)
readWordLiteral text =
  let (word, rest) = Text.span isLetter text
   in case word of
        "true" -> Just (LitBool True, rest)
        "false" -> Just (LitBool False, rest)
        _ -> case colorOfName word of
          Just color -> Just (LitColor color, rest)
          Nothing -> Nothing

-- | The color a written name names, if it names one: the
-- palette of 'Stroke.Picture.Color', by the name each color
-- is called - the same names the workspace parser accepts
-- in a color block's field, in the capitalisation the
-- console writes. A mixed color has no name, so no literal
-- names one: a tag can claim a color the palette names,
-- and no other.
colorOfName :: Text -> Maybe Color
colorOfName name = case name of
  "Red" -> Just Red
  "Orange" -> Just Orange
  "Yellow" -> Just Yellow
  "Green" -> Just Green
  "Blue" -> Just Blue
  "Purple" -> Just Purple
  "Pink" -> Just Pink
  "Brown" -> Just Brown
  "Black" -> Just Black
  "White" -> Just White
  "Teal" -> Just Teal
  _ -> Nothing

-- | The contents of a text literal, up to its closing quote:
-- the walk accumulates the characters read so far, reversed,
-- and an escape is one of the three the grammar names - a
-- quote, a backslash, a newline. A backslash before anything
-- else, or the text ending before its quote, is no literal.
readTextLiteral :: Text -> [Char] -> Maybe (Text, Text)
readTextLiteral text readSoFar = case Text.uncons text of
  Nothing -> Nothing
  Just ('"', rest) -> Just (Text.pack (reverse readSoFar), rest)
  Just ('\\', rest) -> case Text.uncons rest of
    Just ('"', after) -> readTextLiteral after ('"' : readSoFar)
    Just ('\\', after) -> readTextLiteral after ('\\' : readSoFar)
    Just ('n', after) -> readTextLiteral after ('\n' : readSoFar)
    _ -> Nothing
  Just (char, rest) -> readTextLiteral rest (char : readSoFar)

-- | The items of a list literal, up to its closing bracket:
-- an immediate bracket is the empty list; otherwise literals
-- separated by commas, each read by 'readLiteral', with the
-- closing bracket after the last one. A comma with nothing
-- after it, or the text ending first, is no literal.
readListLiteral :: Text -> Maybe ([Literal], Text)
readListLiteral text = case Text.uncons (skipSpaces text) of
  Just (']', rest) -> Just ([], rest)
  _ -> readListItems text []
  where
    readListItems rest readSoFar = do
      (literal, after) <- readLiteral rest
      case Text.uncons (skipSpaces after) of
        Just (',', more) -> readListItems more (literal : readSoFar)
        Just (']', more) -> Just (reverse (literal : readSoFar), more)
        _ -> Nothing

-- | A number literal, read exactly: an optional minus, a
-- whole part, and then either a decimal part or a fraction
-- bar - the three written forms of one rational, assembled
-- from integers, never through a floating-point detour (the
-- same exactness the workspace parser keeps, ADR 0007's
-- numbers being exact). A fraction over zero does not read.
readNumberLiteral :: Text -> Maybe (Rational, Text)
readNumberLiteral text = do
  let (negative, afterSign) = case Text.uncons text of
        Just ('-', rest) -> (True, rest)
        _ -> (False, text)
  (whole, afterWhole) <- readWholePart afterSign
  (magnitude, rest) <- case Text.uncons afterWhole of
    Just ('.', afterPoint) -> do
      (fractionDigits, afterDigits) <- readDigits afterPoint
      let places = Text.length fractionDigits
          fraction = digitsValue fractionDigits % (10 ^ places)
      pure (fromInteger whole + fraction, afterDigits)
    Just ('/', afterBar) -> do
      (denominatorValue, afterDenominator) <- readWholePart afterBar
      if denominatorValue == 0
        then Nothing
        else pure (whole % denominatorValue, afterDenominator)
    _ -> pure (fromInteger whole, afterWhole)
  pure (if negative then negate magnitude else magnitude, rest)

-- | A run of digits and its value, as an integer: the whole
-- part of a number, and a fraction's denominator. No digits
-- is no number.
readWholePart :: Text -> Maybe (Integer, Text)
readWholePart text = do
  (digits, rest) <- readDigits text
  pure (digitsValue digits, rest)

-- | The digit run at the front of a text, and the text after
-- it: at least one digit, or nothing.
readDigits :: Text -> Maybe (Text, Text)
readDigits text =
  let (digits, rest) = Text.span isDigit text
   in if Text.null digits then Nothing else Just (digits, rest)

-- | The integer a digit run names, built digit by digit.
digitsValue :: Text -> Integer
digitsValue =
  Text.foldl' (\total digit -> total * 10 + toInteger (digitValue digit)) 0
  where
    digitValue digit = fromEnum digit - fromEnum '0'

-- | The spaces before a literal, or between a list's parts:
-- the grammar's one looseness, stated once.
skipSpaces :: Text -> Text
skipSpaces = Text.dropWhile (== ' ')

-- | Read one event of an activity tag's script from its
-- written form: the grammar is the runner's own vocabulary
-- at literal size - @tick@ and the seconds it spans, or
-- @click@ and its two coordinates - each number read by the
-- literal grammar's own number reader, exact as every
-- Stroke number is. A tick's seconds are a span of time, so
-- they are never negative; a click's coordinates are the
-- stage's, which run negative as happily as positive.
-- Anything else - another word, a missing number, words
-- after the event - does not read, and the refusal names
-- the whole text that was offered.
parseEvent :: Text -> Either TagError Event
parseEvent offered = case readEventText offered of
  Just event -> Right event
  Nothing -> Left (UnreadableEvent offered)

-- | One event from the front of a text, whole: the word
-- names the event, and the numbers it carries follow it.
-- The reader answers only a complete event - a word with
-- half its numbers is no event at all.
readEventText :: Text -> Maybe Event
readEventText text = case Text.stripPrefix "tick" (skipSpaces text) of
  Just rest -> do
    (seconds, after) <- readNumberLiteral (skipSpaces rest)
    if seconds < 0 || not (Text.null (skipSpaces after))
      then Nothing
      else Just (Tick seconds)
  Nothing -> case Text.stripPrefix "click" (skipSpaces text) of
    Just rest -> do
      (x, afterX) <- readNumberLiteral (skipSpaces rest)
      (y, afterY) <- readNumberLiteral (skipSpaces afterX)
      if Text.null (skipSpaces afterY)
        then Just (Click x y)
        else Nothing
    Nothing -> Nothing

-- | Read a block's stored tag list: the text Blockly kept in
-- the block's data, as the entries it holds, each read on its
-- own - one entry that does not read refuses alone, and the
-- readable tags around it survive, because a list of claims
-- is a list of separate claims. The envelope itself failing
-- to read - not JSON, or JSON that is not the envelope -
-- answers a single refusal, there being no entries to read
-- separately. An envelope holding no entries is no tags.
parseTagData :: Text -> [Either TagError Tag]
parseTagData stored = case eitherDecodeStrict (encodeUtf8 stored) of
  Left message -> [Left (MalformedTagData (Text.pack message))]
  Right value -> case value of
    Aeson.Object envelope -> case KeyMap.lookup "strokeTags" envelope of
      Nothing -> [Left NotTagData]
      Just (Aeson.Array entries) -> map parseTagEntry (Vector.toList entries)
      Just _ ->
        [Left (MalformedTagData "the \"strokeTags\" entry is not a list")]
    _ -> [Left NotTagData]

-- | Read one entry of a stored tag list: an object holding
-- an @expected@ literal, and the parts of one claim form -
-- a @givens@ list of named arguments (or the first form's
-- one unnamed @given@), or an @events@ script. An entry
-- claiming two forms at once is malformed, a claim being
-- one claim; an entry whose @givens@ list is empty claims
-- no call at all, and reads as the value tag it is. A part
-- of any other shape is 'MalformedTagEntry'; a literal or
-- an event that does not read refuses with its own name, so
-- the learner is told which of their words failed, not
-- merely that something did.
parseTagEntry :: Aeson.Value -> Either TagError Tag
parseTagEntry entry = case entry of
  Aeson.Object fields -> do
    expectedText <- literalTextOf fields "expected"
    expected <- parseLiteral expectedText
    tagForm fields expected
  _ -> Left MalformedTagEntry

-- | The claim form of one entry, from the parts it carries:
-- a script makes an activity tag, a givens list an example
-- tag, the first form's single @given@ an example tag with
-- one unnamed given, and no parts at all a value tag. Two
-- forms claimed at once - a script beside either kind of
-- given - is no claim, and refuses as malformed.
tagForm ::
  KeyMap.KeyMap Aeson.Value -> Literal -> Either TagError Tag
tagForm fields expected
  | hasScript && (hasGivens || hasGiven) = Left MalformedTagEntry
  | hasScript = do
      texts <- scriptTextsOf fields
      script <- traverse parseEvent texts
      Right (ActivityTag script expected)
  | hasGivens = do
      givens <- storedGivensOf fields
      Right
        ( if null givens
            then ValueTag expected
            else ExampleTag givens expected
        )
  | hasGiven = case KeyMap.lookup "given" fields of
      Just (Aeson.String givenText) -> do
        given <- parseLiteral givenText
        Right (ExampleTag [Given Nothing given] expected)
      _ -> Left MalformedTagEntry
  | otherwise = Right (ValueTag expected)
  where
    hasScript = KeyMap.member "events" fields
    hasGivens = KeyMap.member "givens" fields
    hasGiven = KeyMap.member "given" fields

-- | The event texts of an entry's script: the @events@ part
-- as a list of texts, each one event's written form. A part
-- that is not a list, or holds something that is not a text,
-- is the entry's own malformedness - the events themselves
-- are read one by one afterwards, by 'parseEvent'.
scriptTextsOf ::
  KeyMap.KeyMap Aeson.Value -> Either TagError [Text]
scriptTextsOf fields = case KeyMap.lookup "events" fields of
  Just (Aeson.Array entries) -> traverse eventTextOf (Vector.toList entries)
  _ -> Left MalformedTagEntry
  where
    eventTextOf value = case value of
      Aeson.String text -> Right text
      _ -> Left MalformedTagEntry

-- | The givens of an entry's @givens@ list, in their order:
-- each an object holding a @value@ literal and, if the
-- learner stored one, a @name@. A name stored empty is no
-- name - the given stands unnamed, as the first form's
-- givens all do.
storedGivensOf ::
  KeyMap.KeyMap Aeson.Value -> Either TagError [Given]
storedGivensOf fields = case KeyMap.lookup "givens" fields of
  Just (Aeson.Array entries) -> traverse storedGivenOf (Vector.toList entries)
  _ -> Left MalformedTagEntry

-- | One stored given: its value, read by the literal
-- grammar, and its name if it carries a usable one. A given
-- of any other shape is the entry's malformedness.
storedGivenOf :: Aeson.Value -> Either TagError Given
storedGivenOf entry = case entry of
  Aeson.Object fields -> do
    valueText <- literalTextOf fields "value"
    name <- case KeyMap.lookup "name" fields of
      Nothing -> Right Nothing
      Just (Aeson.String nameText) ->
        Right
          ( if Text.null nameText
              then Nothing
              else Just (Name nameText)
          )
      Just _ -> Left MalformedTagEntry
    value <- parseLiteral valueText
    Right (Given name value)
  _ -> Left MalformedTagEntry

-- | The written literal an entry holds under one key, as
-- text: missing, or present but not a text, is the entry's
-- own malformedness.
literalTextOf ::
  KeyMap.KeyMap Aeson.Value -> Text -> Either TagError Text
literalTextOf fields key = case KeyMap.lookup (Key.fromText key) fields of
  Just (Aeson.String literalText) -> Right literalText
  _ -> Left MalformedTagEntry

-- | Check one tag against one expression: evaluate the
-- expression, apply it to the tag's givens one at a time if
-- it gives any, and compare the answer with the claim. The
-- comparison is value equality over the kinds a literal can
-- name - a number, a text, a boolean, a color, a list of
-- those - and an answer of any other kind is not a failed
-- claim but an uncheckable one: a tag cannot yet say what a
-- picture should be. An activity tag has no check here: its
-- claim is about a run, and an expression has no run - that
-- mismatch is named, not evaluated past.
checkTag :: Expr -> Tag -> TagOutcome
checkTag expr tag = case tag of
  ActivityTag {} -> CannotCheck EventsOnNonActivity
  _ -> case eval expr of
    Left refusal -> CannotCheck (ProgramRefused refusal)
    Right value -> applyGivens value (tagGivens tag)
  where
    applyGivens value [] = judge value
    applyGivens value (given : rest) = case value of
      VClosure {} ->
        case applyValue value (literalValue (givenValue given)) of
          Left refusal -> CannotCheck (ProgramRefused refusal)
          Right next -> applyGivens next rest
      other -> CannotCheck (GivenToNonFunction (kindOf other))
    judge answer
      | comparable answer =
          if literalValue (tagExpected tag) == answer
            then Holds
            else DoesNotHold answer
      | otherwise = CannotCheck (UncheckableAnswer (kindOf answer))

-- | Check one tag against one activity: the tag's script is
-- unfolded into the run's own events and folded through the
-- runner ('Stroke.Program.runProgram'), and the model the
-- run arrives at is compared with the claim, under the same
-- equality and the same blindnesses as an expression's
-- check. A value tag is the claim with an empty script -
-- the starting model, before anything happens. An example
-- tag has no check here: a frame takes events, not an
-- input, and that mismatch is named, not evaluated past.
checkActivityTag :: Program -> Tag -> TagOutcome
checkActivityTag program tag = case tag of
  ExampleTag {} -> CannotCheck GivenToActivity
  _ -> case unfoldScript (tagScript tag) of
    Left blindness -> CannotCheck blindness
    Right events -> case runProgram program events of
      Left refusal -> CannotCheck (ProgramRefused refusal)
      Right (model, _picture) -> judge model
  where
    judge model
      | comparable model =
          if literalValue (tagExpected tag) == model
            then Holds
            else DoesNotHold model
      | otherwise = CannotCheck (UncheckableAnswer (kindOf model))

-- | The script an activity claim runs: a value tag's empty
-- script, or an activity tag's own. (An example tag's claim
-- is refused before this is asked.)
tagScript :: Tag -> [Event]
tagScript tag = case tag of
  ValueTag _ -> []
  ExampleTag _ _ -> []
  ActivityTag script _ -> script

-- | Unfold a script into the events of the run it names: a
-- click is delivered as it stands, and a tick of @n@ seconds
-- is the clock's own ticks arriving one by one - @n@ times
-- the steps in a second of them, each carrying the time
-- since the run started, the count running on across the
-- script's other events, because the clock does not restart
-- at a click. A tick that does not land on a whole count of
-- steps cannot be delivered at all, and refuses with its
-- seconds named.
unfoldScript :: [Event] -> Either TagBlindness [Event]
unfoldScript = unfoldFrom 0
  where
    unfoldFrom _ [] = Right []
    unfoldFrom step (event : rest) = case event of
      Click x y -> (Click x y :) <$> unfoldFrom step rest
      Tick seconds ->
        let scaled = seconds * fromIntegral stepsPerSecond
         in if denominator scaled /= 1 || scaled < 0
              then Left (TickOffTheStep seconds)
              else
                let count = numerator scaled
                    ticks =
                      map
                        (tickAtStep . fromInteger)
                        [step + 1 .. step + fromInteger count]
                 in (ticks ++) <$> unfoldFrom (step + fromInteger count) rest

-- | Whether a value is one a tag can claim: the kinds a
-- literal names, with a list comparable exactly when every
-- item in it is - a list holding a picture is a picture's
-- company, and no literal names it.
comparable :: Value -> Bool
comparable value = case value of
  VNumber _ -> True
  VText _ -> True
  VBool _ -> True
  VColor _ -> True
  VList values -> all comparable values
  _ -> False

-- | Check one of a block's tags, refusals first: a tag that
-- did not read cannot be checked, and neither can a tag on a
-- block whose program did not parse - each refusal named
-- before any evaluation happens, because a learner fixing
-- the block should meet the refusal that is theirs to fix,
-- in the order the readings happened.
checkBlockTag ::
  Either BlocklyError Expr -> Either TagError Tag -> TagOutcome
checkBlockTag program tagSlot = case tagSlot of
  Left tagError -> CannotCheck (TagUnreadable tagError)
  Right tag -> case program of
    Left blockError -> CannotCheck (ProgramUnreadable blockError)
    Right expr -> checkTag expr tag

-- | Check one of a frame's tags, refusals first, as
-- 'checkBlockTag' checks a block's: the frame's reading is
-- a whole program rather than one expression, so the check
-- is the activity check - the two paths stand side by side
-- because a workspace holds both kinds of tagged block.
checkFrameTag ::
  Either BlocklyError Program -> Either TagError Tag -> TagOutcome
checkFrameTag program tagSlot = case tagSlot of
  Left tagError -> CannotCheck (TagUnreadable tagError)
  Right tag -> case program of
    Left blockError -> CannotCheck (ProgramUnreadable blockError)
    Right activity -> checkActivityTag activity tag

-- | The parameter names an expression offers a tag's
-- editor: a function written as nested lambdas - which is
-- every multi-argument function in Stroke, currying being
-- the one construction - offers its binders in order, and
-- anything else offers none. The names are for completion
-- and for the claim's wording: the row shows the function's
-- current names, so a stored name the function has outgrown
-- is quietly superseded at the face, while the check, being
-- positional, never notices (ADR 0027).
parameterNames :: Expr -> [Name]
parameterNames expr = case expr of
  Lambda name body -> name : parameterNames body
  _ -> []

-- | The tags one block carries: its id (the editor's name
-- for it, which is how the shell tells the editor which
-- block a state belongs to), its type (which is how the
-- shell tells a frame from an expression block, the two
-- being checked by different paths), the program its subtree
-- parses to - the reader's refusal if it does not parse -
-- and its stored tags, each read or refused on its own.
data BlockTags = BlockTags
  { taggedBlockId :: Text
  , taggedBlockType :: Text
  , taggedProgram :: Either BlocklyError Expr
  , taggedTags :: [Either TagError Tag]
  }
  deriving (Eq, Show)

-- | Find every tagged block in a workspace: any block whose
-- serialization carries data is a tag carrier - in this
-- editor the data channel is the tags' own (ADR 0027) - and
-- is answered with its program and its tags read. The walk
-- is the whole tree: top-level blocks, the blocks in their
-- inputs, the blocks stacked under them, in the order they
-- stand. A block's tags change nothing about its program:
-- the program here is 'Stroke.Blockly.parseBlock' of the
-- block, exactly as the workspace reader reads it, data and
-- all, and the data is not the parser's business.
workspaceTags :: Aeson.Value -> [BlockTags]
workspaceTags = walk
  where
    walk (Aeson.Object block) =
      found block ++ concatMap walk (KeyMap.elems block)
    walk (Aeson.Array items) = concatMap walk (Vector.toList items)
    walk _ = []
    found block = case (blockIdentityOf block, blockDataOf block) of
      (Just (blockType, blockId), Just stored) ->
        [ BlockTags
            blockId
            blockType
            (parseBlock (Aeson.Object block))
            (parseTagData stored)
        ]
      _ -> []

-- | The identity of a block object, if the object is a
-- block: its type and its id, both as text - the two facts
-- Blockly's serialization gives every block and nothing
-- else in a workspace holds together.
blockIdentityOf :: KeyMap.KeyMap Aeson.Value -> Maybe (Text, Text)
blockIdentityOf block =
  case (KeyMap.lookup "type" block, KeyMap.lookup "id" block) of
    (Just (Aeson.String blockType), Just (Aeson.String blockId)) ->
      Just (blockType, blockId)
    _ -> Nothing

-- | The stored data of a block object, if it carries any:
-- Blockly keeps a block's data as one text, and a block with
-- none is a block with no tags.
blockDataOf :: KeyMap.KeyMap Aeson.Value -> Maybe Text
blockDataOf block = case KeyMap.lookup "data" block of
  Just (Aeson.String stored) -> Just stored
  _ -> Nothing
