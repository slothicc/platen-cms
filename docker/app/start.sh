#!/usr/bin/env bash
# Builds the app, runs migrations, then runs the web server, queue worker and scheduler side by side.
# If any process exits, the others are stopped too, so the container never runs half an app.
set -euo pipefail

cargo build

app="$CARGO_TARGET_DIR/debug/laravel-rust"

"$app" migrate --force

"$app" queue:work &
"$app" schedule:work &
"$app" &

stop() {
    kill -TERM $(jobs -p) 2>/dev/null || true
    wait
}

trap 'stop; exit 0' TERM INT

status=0
wait -n || status=$?

stop
exit "$status"
