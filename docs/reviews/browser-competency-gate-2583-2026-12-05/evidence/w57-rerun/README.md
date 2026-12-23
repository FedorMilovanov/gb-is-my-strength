# W57 diagnostic rerun captures

The diagnostic rerun report is `../w57-diagnostic-report.json`. It records hashes for the complete 23-image capture set. Twenty-one files have the same SHA-256 as their counterparts in `../w57/`; only the two images stored here differ:

- `tablet-768.jpg`
- `native-1120.jpg`

All other screenshot bytes are represented by the original `../w57/` files. The rerun report has 44 scenes, no findings and no failures; the process exited 0. This folder is not a replacement for the original screenshot corpus.
