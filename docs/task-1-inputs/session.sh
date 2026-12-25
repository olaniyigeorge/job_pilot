export DATABASE_URL='' TELEGRAM_BOT_TOKEN='' TELEGRAM_CHAT_ID=''
export JOBPILOT_ENABLE_GMAIL=false JOBPILOT_ENABLE_SHEETS=false
export JOBPILOT_DATA_DIR="$(mktemp -d)"
export JOBPILOT_API_TOKEN=demo-only
replay() {
  local feed=../inputs/feed.mjs
  if [ -f ./docs/task-1-inputs/feed.mjs ]; then
    feed=./docs/task-1-inputs/feed.mjs
  fi
  TITLE="${1:?title}" LISTING="${2:?listing}" node --import tsx --import "$feed" scripts/run-pipeline.ts "${3:---live}" --board=remoteok
}
inspect_store() {
  node -e 'const {jobs,runs}=require(process.env.JOBPILOT_DATA_DIR+"/jobpilot.json"); console.table(jobs.map(({id,title,status})=>({id,title,status}))); console.table(runs.map(({discovered,errors})=>({discovered,errors:errors.length})))'
}
