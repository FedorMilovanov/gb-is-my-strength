#!/usr/bin/env bash
# 0 = proven unrelated, 1 = relevant, 2 = uncertain (caller runs full proof).
# PRs compare the unique merge base; releases compare the published ancestor.
set -euo pipefail
[[ $# == 3 ]] || exit 2
mode=$1
base=$2
head=$3
[[ "$base" =~ ^[a-f0-9]{40}$ && "$head" =~ ^[a-f0-9]{40}$ ]] || exit 2
[[ "$(git rev-parse --verify "${base}^{commit}" 2>/dev/null)" == "$base" ]] || exit 2
[[ "$(git rev-parse --verify "${head}^{commit}" 2>/dev/null)" == "$head" ]] || exit 2
case "$mode" in
  --pr)
    base="$(git merge-base --all "$base" "$head")" || exit 2
    [[ "$base" =~ ^[a-f0-9]{40}$ ]] || exit 2
    ;;
  --release)
    git merge-base --is-ancestor "$base" "$head" || exit 2
    ;;
  *) exit 2 ;;
esac
# Preserve the previous prefix policy, but let Git match real paths (including
# deleted files, both ends of a rename, Unicode and type changes).
paths=(
  ':(top).github/workflows/deploy.yml*'
  ':(top).github/workflows/deploy-candidate-contract.yml*'
  # Shared build/postbuild scripts can change the final Genealogy HTML.
  ':(top)scripts/'
  ':(top)migration/'
  ':(top)public/'
  ':(top)tsconfig.json'
  ':(top)sw.js'
  ':(top)data/scripture-search-index.json'
  ':(top)icons/'
  ':(top)data/genealogy/'
  ':(top)src/pages/rodosloviye/'
  ':(top)src/components/genealogy/'
  ':(top)src/components/rodosloviye/'
  ':(top)src/components/search/'
  ':(top)src/components/article-pilots/_shared/'
  ':(top)src/components/ui/floating-cluster/'
  # Direct dependencies of RodosloviyeBody/Styles and RodosloviyePageHead.
  ':(top)src/lib/asset-version.js'
  ':(top)src/components/reader-platform/ReaderPreferencesHead.astro'
  ':(top)fonts/'
  ':(top)src/runtime/'
  ':(top)src/layouts/'
  ':(top)src/styles/'
  ':(top)css/'
  ':(top)js/'
  ':(top)astro.config.mjs*'
  ':(top)package.json*'
  ':(top)package-lock.json*'
)
if git diff --quiet --no-renames --no-ext-diff --no-textconv --ignore-submodules=none "$base" "$head" -- "${paths[@]}"; then
  exit 0
else
  status=$?
  if [[ "$status" == 1 ]]; then exit 1; fi
  exit 2
fi
