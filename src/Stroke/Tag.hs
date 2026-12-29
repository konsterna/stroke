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
module Stroke.Tag
  ( Literal (..)
  , Tag (..)
  , TagError (..)
  , TagBlindness (..)
  , TagOutcome (..)
  , BlockTags (..)
  , parseLiteral
  , literalValue
  , parseTagData
  , checkTag
  , checkBlockTag
  , workspaceTags
  ) where

import Data.Aeson (eitherDecodeStrict)
import qualified Data.Aeson as Aeson
import qualified Data.Aeson.Key as Key
import qualified Data.Aeson.KeyMap as KeyMap
import Data.Char (isDigit)
import Data.Ratio ((%))
import Data.Text (Text)
import qualified Data.Text as Text
import Data.Text.Encoding (encodeUtf8)
import qualified Data.Vector as Vector
import Stroke.Ast (Expr)
import Stroke.Blockly (BlocklyError, parseBlock)
import Stroke.Eval (EvalError, applyValue, eval)
import Stroke.Value (Value (..), ValueKind, kindOf)

-- | A literal: a value written in the small written form a
-- tag's claim is stated in. The forms are the ones a learner
-- can write plainly in a tag's editor - a number, a text in
-- quotes, a boolean, a list of literals - and no others: a
-- picture, a sound, or a function has no written form here,
-- which is why a tag cannot claim one (a later form of tag,
-- named in ADR 0027, may teach it one).
data Literal
  = LitNumber Rational
  | LitText Text
  | LitBool Bool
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
  LitList literals -> VList (map literalValue literals)

-- | A tag: one claim tied to one block. A value tag claims
-- what the block's expression answers; an example tag - one
-- carrying a given input - claims what the block's function
-- answers for that input. Stroke's functions are curried, so
-- an example tag gives the first argument only (ADR 0027):
-- one example is one call, and a function earns several tags
-- the way it earns several examples.
data Tag = Tag
  { -- | The input an example tag gives the function, if it
    -- gives one. A tag with no given input is a value tag.
    tagGiven :: Maybe Literal
  , -- | The answer the tag claims.
    tagExpected :: Literal
  }
  deriving (Eq, Show)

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
    -- or an object whose expected answer (or given input) is
    -- missing or not a written literal at all.
    MalformedTagEntry
  | -- | A literal in an entry did not read in the literal
    -- grammar. Carries the text that did not read.
    UnreadableLiteral Text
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
    -- picture, a sound, a function, an event, a color. The
    -- claim forms for those are a later form of tag
    -- (ADR 0027). Carries the answer's kind.
    UncheckableAnswer ValueKind
  | -- | An example tag gave an input to a block whose answer
    -- is not a function. Carries the answer's kind.
    GivenToNonFunction ValueKind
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
-- the four forms of 'Literal' and nothing else - a number
-- (whole, decimal, or a fraction, all exact, as every Stroke
-- number is), a text in double quotes (a quote or a backslash
-- inside it is escaped with a backslash, as is a newline), a
-- boolean, or a list of literals between square brackets,
-- separated by commas. Spaces around a literal, and around a
-- list's commas, are ignored. Anything else - a bare word, an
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
  Just ('t', _) -> do
    after <- Text.stripPrefix "true" (skipSpaces text)
    pure (LitBool True, after)
  Just ('f', _) -> do
    after <- Text.stripPrefix "false" (skipSpaces text)
    pure (LitBool False, after)
  Just (first, _)
    | isDigit first || first == '-' -> do
        (number, after) <- readNumberLiteral (skipSpaces text)
        pure (LitNumber number, after)
    | otherwise -> Nothing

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
      (denominator, afterDenominator) <- readWholePart afterBar
      if denominator == 0
        then Nothing
        else pure (whole % denominator, afterDenominator)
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
-- an @expected@ literal, and, for an example tag, a @given@
-- one - each a written literal, as text. An entry of any
-- other shape is 'MalformedTagEntry'; a literal that does
-- not read refuses with its own name, so the learner is told
-- which of their words failed, not merely that something did.
parseTagEntry :: Aeson.Value -> Either TagError Tag
parseTagEntry entry = case entry of
  Aeson.Object fields -> do
    expectedText <- literalTextOf fields "expected"
    givenText <- case KeyMap.lookup "given" fields of
      Nothing -> Right Nothing
      Just (Aeson.String given) -> Right (Just given)
      Just _ -> Left MalformedTagEntry
    expected <- parseLiteral expectedText
    given <- traverse parseLiteral givenText
    Right (Tag given expected)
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
-- expression, apply it first if the tag gives an input, and
-- compare the answer with the claim. The comparison is value
-- equality over the kinds a literal can name - a number, a
-- text, a boolean, a list of those - and an answer of any
-- other kind is not a failed claim but an uncheckable one:
-- a tag cannot yet say what a picture should be.
checkTag :: Expr -> Tag -> TagOutcome
checkTag expr tag = case tagGiven tag of
  Nothing -> judge (eval expr)
  Just given -> case eval expr of
    Left refusal -> CannotCheck (ProgramRefused refusal)
    Right value -> case value of
      VClosure {} -> judge (applyValue value (literalValue given))
      other -> CannotCheck (GivenToNonFunction (kindOf other))
  where
    judge evaluated = case evaluated of
      Left refusal -> CannotCheck (ProgramRefused refusal)
      Right answer
        | comparable answer ->
            if literalValue (tagExpected tag) == answer
              then Holds
              else DoesNotHold answer
        | otherwise -> CannotCheck (UncheckableAnswer (kindOf answer))

-- | Whether a value is one a tag can claim: the kinds a
-- literal names, with a list comparable exactly when every
-- item in it is - a list holding a picture is a picture's
-- company, and no literal names it.
comparable :: Value -> Bool
comparable value = case value of
  VNumber _ -> True
  VText _ -> True
  VBool _ -> True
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

-- | The tags one block carries: its id (the editor's name
-- for it, which is how the shell tells the editor which
-- block a state belongs to), the program its subtree parses
-- to - the reader's refusal if it does not parse - and its
-- stored tags, each read or refused on its own.
data BlockTags = BlockTags
  { taggedBlockId :: Text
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
    found block = case (blockIdOf block, blockDataOf block) of
      (Just blockId, Just stored) ->
        [ BlockTags
            blockId
            (parseBlock (Aeson.Object block))
            (parseTagData stored)
        ]
      _ -> []

-- | The id of a block object, if the object is a block: a
-- block is known by holding a type and an id, both as text -
-- the two facts Blockly's serialization gives every block
-- and nothing else in a workspace holds together.
blockIdOf :: KeyMap.KeyMap Aeson.Value -> Maybe Text
blockIdOf block = case (KeyMap.lookup "type" block, KeyMap.lookup "id" block) of
  (Just (Aeson.String _), Just (Aeson.String blockId)) -> Just blockId
  _ -> Nothing

-- | The stored data of a block object, if it carries any:
-- Blockly keeps a block's data as one text, and a block with
-- none is a block with no tags.
blockDataOf :: KeyMap.KeyMap Aeson.Value -> Maybe Text
blockDataOf block = case KeyMap.lookup "data" block of
  Just (Aeson.String stored) -> Just stored
  _ -> Nothing
