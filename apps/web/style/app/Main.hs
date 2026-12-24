module Main (main) where

import qualified Data.Text.IO as TextIO
import Stroke.Web.Styles (shellCss)
import System.Environment (getArgs)
import System.Exit (exitFailure)
import System.IO (hPutStrLn, stderr)

-- | The stylesheet generator: render Stroke's own stylesheet
-- (ADR 0014) to the file named on the command line. Site assembly
-- runs this; the output is a build artefact and is never
-- committed.
main :: IO ()
main = do
  args <- getArgs
  case args of
    [outputPath] -> TextIO.writeFile outputPath shellCss
    _ -> do
      hPutStrLn stderr "usage: stroke-css OUTPUT-FILE"
      exitFailure
