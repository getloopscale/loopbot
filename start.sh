#!/bin/sh
# Starts LoopBot in its container, with everything it keeps under the one folder of HOME.
set -eu
export BOTS_DATA_DIR="$HOME/bots" LOOPZERO_HOME="$HOME/loopzero" LOOPZERO_AUTH_HOME="$HOME/account"
export LOOPBOT_KEEPS_BACKUPS_OF="$HOME"
exec ./node_modules/.bin/loopzero start
