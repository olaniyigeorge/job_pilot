#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
target=${1:?Supply a new directory outside this repository}
mkdir "$target"
cp -R docs/task-1-inputs "$target/inputs"
git clone --quiet --no-local --single-branch --branch main . "$target/job_pilot"
cd "$target/job_pilot"
git switch -c task-1/provider-job-identity-safe-upserts 407b683
git remote remove origin
git status --short --branch
