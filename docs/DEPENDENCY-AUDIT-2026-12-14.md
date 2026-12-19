# Dependency audit — 2026-12-14

## Bounded development-tool exception

`npm audit` reports five moderate package entries (not five distinct advisories) in the development/build toolchain. Snapshot command: `npm audit --json` on 2026-12-12 UTC.

| npm audit entry | Direct? | Installed / affected range | Dependency path or cause | Audit's proposed fix |
|---|---:|---|---|---|
| `@astrojs/mdx` | yes | `8.1.6`, range `>=5.0.1` | flagged via vulnerable `astro` peer/toolchain | `@astrojs/mdx@5.0.0` (major downgrade) |
| `astro` | yes | `7.4.12`, range `>=5.16.0` | `astro → svgo` | `astro@5.15.9` (major downgrade) |
| `css-select` | no | `6.0.0`, range `2.1.0–6.0.0` | `svgo → css-select → css-what` | `astro@5.15.9` |
| `css-what` | no | `7.0.0`, range `2.0.0–8.0.0` | `svgo → css-select → css-what` | `astro@5.15.9` |
| `svgo` | no | `4.1.0`, range `>=2.0.0` | `astro → svgo` | `astro@5.15.9` |

The three distinct underlying GitHub advisories are `GHSA-4x64-245j-54h4` (raw selector delimiter re-emission / scope escape), `GHSA-2xp8-p559-r942` (deep selector parse stack exhaustion), and `GHSA-9j36-46c5-8qff` (deep selector serialization stack exhaustion). All affect `css-what` below `8.1.0`. `@astrojs/mdx`'s npm entry is via Astro and is not a fourth GHSA.

The affected packages are build tooling, not shipped production dependencies: `npm audit --omit=dev --audit-level=low` completed with `found 0 vulnerabilities`. The current `svgo@4.1.0` constrains `css-select` to `^6.0.0`; installed `css-select@6.0.0` constrains `css-what` to `^7.0.0`. Registry metadata exposes `css-select@7.0.0` with `css-what@^8.0.0`, but that major is outside SVGO's declared range. `css-what@8.1.0` would be a compatible semver match for css-select 6's `^7.0.0`? No: it is outside that range. No compatible override chain was identified or tested; do not force `css-what@8.1.0` under css-select 6 or replace SVGO's dependency with css-select 7.

`npm audit fix --force` proposes downgrading Astro to `5.15.9`, which is incompatible with this repository's Astro 7 / MDX 8 contract. No forced fix or speculative override was applied. Revisit when Astro/SVGO publish a compatible dependency update, then run the full production-like build and static/browser contracts before removing this exception.
