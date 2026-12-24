set -eu
wrangler dev --local --config sites/worker/wrangler.jsonc \
  --ip 127.0.0.1 --host 127.0.0.1 --port 8788 --show-interactive-dev-session=false &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
node sites/worker/smoke.mjs
