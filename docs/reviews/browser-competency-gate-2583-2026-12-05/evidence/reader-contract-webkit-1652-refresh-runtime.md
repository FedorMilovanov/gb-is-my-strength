# Fresh WebKit contract rerun

- Target: PR #2583 exact head `8c68656e4efcbb16e6cd952d4260f930e7a84f3d`, detached worktree `/tmp/gb-reader-8c68656`.
- Build: exact-head production-like build passed before the browser rerun.
- Contract: `scripts/reader-controls-residual-browser-contract.mjs`, `READER_CONTROLS_BROWSERS=webkit`.
- Result: exit 0; WebKit **1,568/1,568 PASS**, mobile + desktop; see adjacent JSON/Markdown and log.
- Runtime: isolated Playwright / playwright-core `1.65.2`, WebKit revision `2388`, WebKit `27.2`, AuditRepo-approved launcher and pinned runtime material. Project lockfile remains `1.62.1`; only ignored `node_modules` links were temporarily redirected for the run and restored immediately afterward. No Product source, lockfile, test script, or workflow was edited.
- Compatibility probe: a preceding fresh combined-engine probe through the project Playwright `1.62.1` could not create a WebKit page and returned `Protocol error (Emulation.setAuthCredentials): Some arguments ... can't be processed`. That was a compatibility failure before the contract, not a contract result. The contract was then run with the isolated `1.65.2` runtime and passed.
- Scope: this validates the requested project contract against the isolated original WebKit engine. It does not certify WebKit's internal OS process sandbox, headful/GPU rendering, physical devices, or local Firefox. The install's separate internal-sandbox diagnostic did not complete; its install/acceptance and smoke evidence remains in the earlier files.
