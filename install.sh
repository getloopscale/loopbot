#!/bin/sh
# Installs LoopBot, or updates it, on a Linux machine with Docker:
#
#   curl -fsSL https://github.com/getloopscale/loopbot/releases/latest/download/install.sh | sh
#
# LOOPBOT_HOME   where everything is kept (default: ~/.loopbot)
# LOOPBOT_PORT   the port on this machine (default: 3000)
# LOOPBOT_URL    the address you open it at, behind a proxy with HTTPS
# LOOPBOT_IMAGE  the image to run
# LOOPBOT_RESTORE  the name of a backup under $LOOPBOT_HOME/backups to go back to, such as 2026-12-30
set -eu

image="${LOOPBOT_IMAGE:-ghcr.io/getloopscale/loopbot:latest}"
data="${LOOPBOT_HOME:-$HOME/.loopbot}"
port="${LOOPBOT_PORT:-3000}"
socket=/var/run/docker.sock

fail() {
  echo "loopbot: $*" >&2
  exit 1
}

[ "$(uname -s)" = Linux ] || fail "runs on Linux for now (this is $(uname -s))"
command -v docker >/dev/null 2>&1 || fail "Docker is required: https://docs.docker.com/engine/install/"
docker info >/dev/null 2>&1 || fail "this user cannot reach Docker. Start it, or add yourself to its group: sudo usermod -aG docker $(id -un)"
[ -S "$socket" ] || fail "Docker does not listen on $socket"
case "$data" in /*) ;; *) fail "LOOPBOT_HOME has to be a full path" ;; esac

[ -z "${LOOPBOT_RESTORE:-}" ] || [ -f "$data/backups/$LOOPBOT_RESTORE/manifest.json" ] ||
  fail "there is no backup $LOOPBOT_RESTORE in $data/backups"

echo "loopbot: downloading $image"
# An image that only exists here, such as one you built, has nothing to download.
pulled="$(docker pull "$image" 2>&1)" || docker image inspect "$image" >/dev/null 2>&1 ||
  fail "could not download $image: $pulled"

mkdir -p "$data"
chmod 700 "$data"
# Thirty seconds, so the browsers of the bots have time to write their logins.
docker stop --time 30 loopbot >/dev/null 2>&1 || true
docker rm loopbot >/dev/null 2>&1 || true

if [ -n "${LOOPBOT_RESTORE:-}" ]; then
  docker run --rm --network none --user "$(id -u):$(id -g)" --volume "$data:$data" --env HOME=/tmp "$image" \
    node src/server/backup/restore.ts "$data" "$LOOPBOT_RESTORE" ||
    fail "the backup was not restored, and nothing changed. Run this again without LOOPBOT_RESTORE to start LoopBot"
fi

# The bots' computers are containers of this same Docker, on ports of this machine's loopback.
docker run --detach --name loopbot --restart unless-stopped --stop-timeout 30 --network host \
  --user "$(id -u):$(id -g)" --group-add "$(stat -c %g "$socket")" \
  --volume "$socket:$socket" --volume "$data:$data" \
  --env HOME="$data" --env PORT="$port" --env LOOPBOT_IMAGE="$image" ${LOOPBOT_URL:+--env LOOPBOT_URL="$LOOPBOT_URL"} \
  "$image" >/dev/null

# The link is in the log before the server listens.
answers() {
  docker exec loopbot node -e 'fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))' 2>/dev/null
}

tries=0
until link="$(docker logs loopbot 2>&1 | grep -o 'http[^ ]*#ticket=[^ ]*' | tail -n 1)" && [ -n "$link" ] && answers; do
  tries=$((tries + 1))
  if [ "$tries" -gt 60 ] || [ "$(docker inspect --format '{{.State.Running}}' loopbot)" != true ]; then
    docker logs --tail 20 loopbot >&2
    fail "did not start"
  fi
  sleep 1
done

if [ -n "${SSH_CONNECTION:-}" ] && [ -z "${LOOPBOT_URL:-}" ]; then
  echo
  echo "LoopBot answers only on this server. On your own computer, open a tunnel to it first:"
  echo "  ssh -L $port:localhost:$port $(id -un)@$(echo "$SSH_CONNECTION" | cut -d ' ' -f 3)"
fi
cat <<MESSAGE

LoopBot is running. Open this link to sign in. It works once, for an hour:
  $link

For a new link:  docker kill --signal USR2 loopbot && sleep 1 && docker logs --tail 5 loopbot
To stop it:      docker stop loopbot
Your data:       $data
MESSAGE
