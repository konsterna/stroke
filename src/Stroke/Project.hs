-- | The Stroke project file: the one artifact a learner saves,
-- shares, and opens again (ADR 0021).
--
-- The functional concept this module demonstrates is the same
-- boundary discipline as 'Stroke.Blockly', one layer out: parse,
-- don't validate. A project file arrives as bytes - untrusted,
-- possibly written by another program or another Stroke - and
-- leaves this module either as a 'ProjectFile' the shell can
-- trust or as a named 'ProjectError' it can show. Nothing here
-- throws, guesses, or repairs silently.
--
-- The file itself is a small wrapper. Inside it sits a Blockly
-- workspace serialization, which on its own is only a view of a
-- program (ADR 0004); the wrapper adds the two facts that make
-- the bytes a project - whose format this is, and which version
-- of it - so a file can be refused by name instead of failing
-- mysteriously in the editor. The workspace stores block types
-- and field values only, never rendered label text, so a project
-- file means the same program in every user-interface language
-- (ADR 0007).
module Stroke.Project
  ( ProjectError (..)
  , ProjectFile (..)
  , projectFormatName
  , projectFormatVersion
  , parseProjectFile
  , renderProjectFile
  ) where

import Data.Aeson (Value (..), eitherDecodeStrict, encode)
import qualified Data.Aeson.KeyMap as KeyMap
import Data.ByteString (ByteString)
import qualified Data.ByteString.Lazy as LazyByteString
import Data.Scientific (Scientific)
import Data.Text (Text)

-- | A project file, parsed: the workspace it carries, as the
-- JSON value the file stated. The shell hands this value back
-- to the editor to load; what the workspace means is
-- 'Stroke.Blockly''s business, as always.
newtype ProjectFile = ProjectFile
  { projectWorkspace :: Value
  }
  deriving (Eq, Show)

-- | Everything that can be wrong with a project file, as data:
-- one constructor per refusal, so the shell can word each one
-- for a learner and a refused file is never a blank screen.
data ProjectError
  = -- | The bytes are not a Stroke project file: not JSON, not
    -- an object, a different format's name, or a version this
    -- format never had (missing, not a number, or below 1).
    NotAProjectFile
  | -- | The file is a Stroke project, but written by a newer
    -- format than this build reads. Carries the version found.
    NewerProjectVersion Scientific
  | -- | The wrapper is a Stroke project, but the workspace
    -- inside it cannot be read: missing, not an object, or
    -- holding no blocks object.
    UnreadableProjectWorkspace
  deriving (Eq, Show)

-- | The format's name: the value of the file's @format@ field,
-- and the first thing the parser checks. A file without it is
-- not a Stroke project, whatever else it holds.
projectFormatName :: Text
projectFormatName = "stroke-project"

-- | The format version this build writes and reads. Version 1
-- is the first format; a file stating a higher version is
-- refused by name ('NewerProjectVersion') rather than opened
-- hopefully, and a lower one never existed.
projectFormatVersion :: Int
projectFormatVersion = 1

-- | Read project-file bytes as a 'ProjectFile', or name the
-- refusal. The checks run from the outside in - is it JSON, is
-- it this format, is it a version this build reads, is the
-- workspace inside it shaped like one - and each failure is
-- its own constructor. Fields the parser does not know are
-- ignored: they change nothing this version reads, and the
-- version field is the lever for anything that would.
parseProjectFile :: ByteString -> Either ProjectError ProjectFile
parseProjectFile bytes =
  case eitherDecodeStrict bytes of
    Left _ -> Left NotAProjectFile
    Right value -> case value of
      Object fields -> parseProjectFields fields
      _ -> Left NotAProjectFile

-- | The fields of a project-file object, checked in order.
parseProjectFields ::
  KeyMap.KeyMap Value -> Either ProjectError ProjectFile
parseProjectFields fields = do
  case KeyMap.lookup "format" fields of
    Just (String name) | name == projectFormatName -> Right ()
    _ -> Left NotAProjectFile
  case KeyMap.lookup "version" fields of
    Just (Number version) -> checkVersion version
    _ -> Left NotAProjectFile
  case KeyMap.lookup "workspace" fields of
    Just workspace@(Object workspaceFields)
      | Just (Object _) <- KeyMap.lookup "blocks" workspaceFields ->
          Right (ProjectFile workspace)
    _ -> Left UnreadableProjectWorkspace

-- | A stated version against the one this build reads: equal
-- is the format as written; above it is a newer Stroke's file;
-- below it is a version no Stroke ever wrote, which is to say
-- not this format at all.
checkVersion :: Scientific -> Either ProjectError ()
checkVersion version
  | version == fromIntegral projectFormatVersion = Right ()
  | version > fromIntegral projectFormatVersion =
      Left (NewerProjectVersion version)
  | otherwise = Left NotAProjectFile

-- | Write a project file: the format name, the version, and
-- the workspace, as one JSON object. Rendering is the exact
-- inverse of 'parseProjectFile' - a rendered file always
-- parses, to the project it was rendered from.
renderProjectFile :: ProjectFile -> ByteString
renderProjectFile project =
  LazyByteString.toStrict . encode $
    Object
      ( KeyMap.fromList
          [ ("format", String projectFormatName)
          , ("version", Number (fromIntegral projectFormatVersion))
          , ("workspace", projectWorkspace project)
          ]
      )
