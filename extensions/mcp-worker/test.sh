set -eu
wrangler dev --local --config extensions/mcp-worker/wrangler.jsonc \
  --ip 127.0.0.1 --host 127.0.0.1 --port 8787 --show-interactive-dev-session=false &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
node extensions/mcp-flow/tests/worker-smoke.mjs
