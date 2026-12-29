# Reader — ARGON Classic: historical visual source (owner decision 2026-11-21)

> **Superseded for the Gill/W57 Product composition by the owner-approved comparison (2026-12-20; SHA-256 `d905adde6aebc3550b64f8d211178001f060d8cfeff0337a32d6b427b493d999`).** The canonical composition is the Gill mobile Reader with its visible Analytics top-bar control, existing four-part series shelf/carousel and bottom Part II bar across 320–430px, plus one integrated W57 desktop rail beginning at 1121px. The 1121–1359px alternate outline/native-rail mode is not accepted. The November 21 desktop-only restrictions below are historical; do not use them to select or invent another design. The reference PNG was recorded at `research/reader-w57-pilot/references/gill-owner-accepted-comparison-2026-12-20.png`; its bytes are not present in this branch, so do not substitute a different image.


**Historical owner scope, 2026-11-21 (superseded 2026-12-25):** ARGON Classic is the visual direction for **MOBILE Reader only**. DESKTOP W57 is finished and must not be changed. The desktop Classic W58 experiment is rejected and reverted to pre-W58 baseline 42648ab7e; keep the mobile Classic typography, mobile Bible shelf and mobile notes. PR #2352 remains Draft/HOLD.

## Source provenance — verified from the actual archives on DESKTOP-O3FDOA4

- **Primary, original ARGON / Classic reference:** `C:\Users\Fedor\Downloads\GEMINI ARGON--3.zip`, 19 archive entries; SHA-256 `d937997ec00ae3a5c6949ced2074dac9b6121e678fe9364e4b46cdcb9efce956`. Read `src/index.css`, `src/components/{RightResearchPanel,LeftNavigation,CenterArticle,MobileDrawers}.tsx` as a design specimen, not deployable React code. A second 19-entry archive, `GEMINI 4 ARGON theological-research-panel-prototype.zip`, also exists; do not silently treat archive hashes as equal.
- **Non-primary ARGON UPDATE source:** `C:\Users\Fedor\Downloads\ARGON UPDATE.zip`, 36 entries; SHA-256 `515108ba29b5c5c0f2d771c1c8b9bab6948f56411cec419ee4fdd8d6117c73d0`.
- **Actual W57 visual chain is currently based on UPDATE:** `research/reader-w57-pilot/assets/reader_argon_first.css` line 4 declares `ARGON UPDATE.zip/src/{components/LeftNavigation.tsx,BookTOC.tsx,RightResearchPanel.tsx,reader.css,index.css}`. Its W51 CSS includes an isolated “ARGON classic” patch, not a wholesale Classic restoration. This is the factual cause of the owner's concern.
- Archive paths are **evidence paths on the owner's PC**, not runtime dependencies or assets to bundle in production. Never commit the zip or extracted font binaries solely to satisfy this document.

## Verified design differences

| Role | Original Classic: `GEMINI ARGON--3.zip/src/index.css` | Current UPDATE / W57 |
| --- | --- | --- |
| UI and controls | **Inter**, system sans fallback | Source Sans 3 |
| Long-form text / Scripture | **Literata**, serif fallback | Update uses Lora; Gill mobile formerly used Cormorant before Classic W58 |
| Display titles / drop cap | **Cormorant Garamond** | Cormorant already exists, but role assignments differ |
| References / metadata | **JetBrains Mono** | Mix of Source Sans 3 and occasional Mono |
| Light canvas / folio / panel | `#F6F3EC` / `#FBF9F5` / `#EFECE4` | Update uses `#fdfcf9` / `#ffffff` / `#f4f2ed` |
| Dark canvas / folio / panel | `#121316` / `#17191D` / `#1D2025` | Update uses `#0e1116` / `#161a21` / `#13171e` |
| Bronze / rubric | `#8C6239` / `#9B2C2C` | Update foregrounds `#7a2e2e` in multiple roles |
| Hairline | `#DFD9CE` day, `#2A2E35` night | Update uses `#e5e2dc` day and darker blue-grey variant |

Original Classic's Scripture window (`RightResearchPanel.tsx`) includes one selected passage, a horizontally scrollable reference strip, contextual/exegetical controls, citation in **Literata**, and mono reference labels. On mobile, the owner's explicit **two-row horizontally scrollable** reference strip takes precedence over the source's single-row specimen. This adapts presentation without inventing new Scripture data or abandoning the approved projection.

## Historical implementation precedence — superseded 2026-12-25

1. **Historical restriction; superseded 2026-12-25.** The owner-approved 2026-12-20 comparison is now canonical: the integrated W57 desktop rail begins at 1121px. Do not restore the 1121–1359px `#npUOutline` alternative or the rejected W58 desktop Classic. Do not invent a third layout.
2. **Historical mobile-only scope; superseded 2026-12-25.** Keep the owner-approved Gill mobile composition: visible Analytics in the top bar, the existing series shelf/carousel and the bottom Part II bar. Retain the approved mobile Classic typography and licensed fonts; do not replace this composition with another variant.
3. Retain compact top bar, Product Play/progress/speed, bottom bar, two-row scrolling Scripture shelf, projected Bible text, separate jump to article, focus, reading position and exact annotations.
4. Historical W58 test matrix: mobile 320/390 in Chromium/WebKit with both themes and the long 18-reference shelf. The current W57/Gill acceptance is defined by PR #2525: mobile 320/360/375/390/414/430px and desktop 1121/1199/1200/1280/1359/1360/1440/1600/1920px, across Chromium, Firefox and WebKit.
5. The desktop-only W58 skin reader_argon_classic_finish.css was withdrawn; its preview.py and MANIFEST.json entries are restored exactly to pre-W58. Historical W58 desktop screenshots are NOT the accepted desktop design.
6. PR #2352 Draft/HOLD was the November 2026 decision. It is historical and does not govern the current lane. PR #2525 is the single current merge target; keep it Draft/HOLD until exact-head browser/CI gates pass. No production deployment before merge.
## W58 implementation evidence — historical (21 November 2026)

- **Historical mobile acceptance only:** Classic styling in GillMobileMarginalia.astro; native Play, notes and ScriptureDataProjection unchanged. W58 desktop skin was removed, preview.py and MANIFEST restored exactly to pre-W58.
- Local licensed font assets: fonts/Literata and fonts/JetBrainsMono. Both use Fontsource v5.3.0, SIL OFL 1.1, Cyrillic+Latin subsets and license notices. Inter and Cormorant Garamond were already present. Do not remove font licenses.
- Verified Node 22 strangler:build: 658 checked Astro files, 0 errors, 0 warnings; 112 generated pages; postbuild G-1 to G-8 pass.
- Chromium+WebKit mobile 320/390 both themes, actual loaded fonts, Genesis 1:2, Exodus 19:9 and two-row 18-ref shelf are the retained mobile acceptance results. The former desktop Classic tests are historical only; the accepted desktop is W57 before W58.
- **Historical mobile screenshots:** dist/reader-classic-mobile-day.png, dist/reader-classic-mobile-night.png; local mobile review dist/mobile-gill-classic-review.html. Any W58 desktop Classic screenshot shows a rejected experiment.
- **Historical open items at that time:** one shared semantic section material provider for all Reader surfaces, pre-existing CI defects and physical-phone validation. The owner-approved Gill/W57 composition was recorded on 2026-12-20; current technical acceptance and release gates are maintained in PR #2525.