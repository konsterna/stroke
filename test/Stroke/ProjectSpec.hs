-- | Examples for 'Stroke.Project': the project file format
-- (ADR 0021) - what a rendered file looks like, what the parser
-- accepts, and the named refusals for files it does not.
module Stroke.ProjectSpec (spec) where

import Data.Aeson (Value, eitherDecodeStrict)
import Data.ByteString (ByteString)
import Stroke.Project
  ( ProjectError (..)
  , ProjectFile (..)
  , parseProjectFile
  , renderProjectFile
  )
import Test.Hspec (Spec, describe, it, shouldBe)

-- | A JSON value from a literal in this file, decoded with the
-- same decoder the parser uses. A literal here that fails to
-- decode is a bug in the test itself, and 'error' says so at
-- once rather than letting the example fail mysteriously.
json :: ByteString -> Value
json bytes = case eitherDecodeStrict bytes of
  Right value -> value
  Left message -> error ("test literal is not JSON: " <> message)

-- | A small workspace value: one number block, in the shape
-- Blockly's serialization produces.
aWorkspace :: Value
aWorkspace =
  json
    "{\"blocks\":{\"languageVersion\":0,\"blocks\":[{\"type\":\"stroke_number\",\"fields\":{\"NUM\":5}}]}}"

spec :: Spec
spec = do
  describe "rendering a project file" $ do
    it "writes the format name, the version, and the workspace" $
      json (renderProjectFile (ProjectFile aWorkspace))
        `shouldBe` json
          "{\"format\":\"stroke-project\",\"version\":1,\"workspace\":{\"blocks\":{\"languageVersion\":0,\"blocks\":[{\"type\":\"stroke_number\",\"fields\":{\"NUM\":5}}]}}}"
    it "round-trips through the parser unchanged" $
      parseProjectFile (renderProjectFile (ProjectFile aWorkspace))
        `shouldBe` Right (ProjectFile aWorkspace)

  describe "parsing a project file" $ do
    it "reads a file and hands back its workspace" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"version\":1,\"workspace\":{\"blocks\":{\"languageVersion\":0,\"blocks\":[]}}}"
        `shouldBe` Right
          (ProjectFile (json "{\"blocks\":{\"languageVersion\":0,\"blocks\":[]}}"))
    it "ignores fields it does not know, which a later format may add" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"version\":1,\"workspace\":{\"blocks\":{\"languageVersion\":0,\"blocks\":[]}},\"comment\":\"mine\"}"
        `shouldBe` Right
          (ProjectFile (json "{\"blocks\":{\"languageVersion\":0,\"blocks\":[]}}"))

  describe "files that are not Stroke projects" $ do
    it "refuses bytes that are not JSON at all" $
      parseProjectFile "this is not a project"
        `shouldBe` Left NotAProjectFile
    it "refuses JSON that is not an object" $
      parseProjectFile "[1,2,3]"
        `shouldBe` Left NotAProjectFile
    it "refuses an object with a different format name" $
      parseProjectFile
        "{\"format\":\"someone-elses-project\",\"version\":1,\"workspace\":{\"blocks\":{\"blocks\":[]}}}"
        `shouldBe` Left NotAProjectFile
    it "refuses an object with no format name" $
      parseProjectFile
        "{\"version\":1,\"workspace\":{\"blocks\":{\"blocks\":[]}}}"
        `shouldBe` Left NotAProjectFile
    it "refuses a file with no version" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"workspace\":{\"blocks\":{\"blocks\":[]}}}"
        `shouldBe` Left NotAProjectFile
    it "refuses a version written as text" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"version\":\"1\",\"workspace\":{\"blocks\":{\"blocks\":[]}}}"
        `shouldBe` Left NotAProjectFile
    it "refuses version zero, which no Stroke ever wrote" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"version\":0,\"workspace\":{\"blocks\":{\"blocks\":[]}}}"
        `shouldBe` Left NotAProjectFile

  describe "files from a newer Stroke" $ do
    it "refuses version 2 by name, carrying the version it found" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"version\":2,\"workspace\":{\"blocks\":{\"blocks\":[]}}}"
        `shouldBe` Left (NewerProjectVersion 2)
    it "refuses a far-future version the same way" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"version\":99,\"workspace\":{\"blocks\":{\"blocks\":[]}}}"
        `shouldBe` Left (NewerProjectVersion 99)

  describe "files whose workspace cannot be read" $ do
    it "refuses a file with no workspace" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"version\":1}"
        `shouldBe` Left UnreadableProjectWorkspace
    it "refuses a workspace that is not an object" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"version\":1,\"workspace\":42}"
        `shouldBe` Left UnreadableProjectWorkspace
    it "refuses a workspace with no blocks object" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"version\":1,\"workspace\":{\"variables\":[]}}"
        `shouldBe` Left UnreadableProjectWorkspace
    it "refuses a workspace whose blocks are not an object" $
      parseProjectFile
        "{\"format\":\"stroke-project\",\"version\":1,\"workspace\":{\"blocks\":[]}}"
        `shouldBe` Left UnreadableProjectWorkspace
