#!/usr/bin/env bash
set -euo pipefail

# Keep the regression fixtures and live decision on the same predicate.
print_owner_re='^(\.github/workflows/live-mobile-print-pdf-witness\.yml|scripts/live-mobile-print-pdf-witness\.cjs|scripts/live-mobile-print-pdf-release\.cjs|scripts/live-mobile-print-pdf-scope\.sh|\.github/workflows/deploy\.yml|scripts/live-release-contract\.mjs|scripts/release-candidate-lib\.mjs|scripts/fixtures/mobile-print-lock-wave49-routes\.json|js/site-utils\.js|js/site\.js|js/reader-preferences-head\.js|src/runtime/reader-export\.css|src/runtime/reader-actions\.js|src/runtime/print-pagination-geometry\.js|src/layouts/BaseLayout\.astro|css/.*print.*)$'
matches_print_owner() { grep -Eq "$print_owner_re"; }

case "${1:-}" in
  --self-test)
    for file in \
      .github/workflows/live-mobile-print-pdf-witness.yml \
      scripts/live-mobile-print-pdf-witness.cjs scripts/live-mobile-print-pdf-scope.sh \
      scripts/live-mobile-print-pdf-release.cjs .github/workflows/deploy.yml \
      scripts/live-release-contract.mjs scripts/release-candidate-lib.mjs \
      scripts/fixtures/mobile-print-lock-wave49-routes.json \
      js/site-utils.js js/site.js js/reader-preferences-head.js \
      src/runtime/reader-export.css src/runtime/reader-actions.js \
      src/runtime/print-pagination-geometry.js src/layouts/BaseLayout.astro css/print.css css/print.scss
    do
      if ! matches_print_owner <<< "$file"; then
        echo "ERROR: print owner not matched: $file" >&2
        exit 1
      fi
    done
    for file in \
      research/pdf.md src/components/journal/g3History.css \
      src/components/home/HomePageChrome.astro \
      js/reader-preferences-head.js.bak src/runtime/reader-export.css.bak \
      backup/js/reader-preferences-head.js src/runtime/reader-export.scss css/reader.css
    do
      if matches_print_owner <<< "$file"; then
        echo "ERROR: unrelated path matched: $file" >&2
        exit 1
      fi
    done
    echo 'Live mobile PDF print-owner predicate: 25 fixtures PASS'
    ;;
  --match)
    matches_print_owner
    ;;
  *)
    echo "Usage: $0 --self-test | --match (reads paths from stdin)" >&2
    exit 2
    ;;
esac
