# Music preview asset provenance

## W49 · 1 января 2027 · действующие страницы

На трёх обзорных страницах, в указателе и в метаданных использованы семь документированных изображений и три производные копии для соцсетей. [Реестр](overview-images.json) содержит адреса записей и файлов, атрибуцию, статус по данным коллекции, обработку, размеры и SHA-256 исходных и локальных файлов. Кадр органа на главной и декоративные повторы в указателе вписаны в рамки CSS. Копии для соцсетей сохраняют композицию целиком. В витринах 1–3 увеличиваются тот же разворот, лист и гравюра с указанием источника.

Отдельно сохранены две архивные страницы в витринах 6–7, три [обложки очерков](../src/components/music-native-preview/series/covers.json) и три [внутренние иллюстрации](native-preview/plates.json). По Женеве остаётся просьба библиотеки об уведомлении после появления публичного адреса.

Прежние десять сгенерированных картинок и три производные копии выведены из активного дерева, включая неиспользуемую обложку Иустина. Исторический инвентарь ниже относится к прежним файлам. Их можно восстановить по коммиту 57e0a3cd41413300adaf37efd7fd5ec587227ef0. Замороженный образец HTML не менялся.

## Walter archive transfer · 2027-01-01

Current preview adds one facsimile to the 14 JPEGs below (15 total). Source [CANTUS manifest](https://github.com/FedorMilovanov/gb-is-my-strength/blob/a295edb4e33f374dd933ebeef770031246c06b1a/music-worship-arena/native-preview/evidence/w26-integration/manifest.json), [provenance](https://github.com/FedorMilovanov/gb-is-my-strength/blob/a295edb4e33f374dd933ebeef770031246c06b1a/music-worship-arena/native-preview/evidence/w25-walter/provenance.json).

- `music/psalms/img/walter-1524-frame-0013.jpg` · Geystliche gesangk Buchleyn, Wittenberg 1524. Bayerische Staatsbibliothek, München, Rar. 6 g. Tenor, A iiij, frame 13. [Catalogue](https://nbn-resolving.org/urn:nbn:de:bvb:12-bsb00027050-6) · [IIIF](https://api.digitale-sammlungen.de/iiif/presentation/v2/bsb00027050/manifest) · [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/).
- Exact institutional derivative from the existing repository. 1400 × 1177 pixels, 228908 bytes, SHA-256 `9236546bd4af1dc3581cc334ca609b1e54282187df20a3b415abc7f535de4e97`. No new acquisition, crop, transcription or audio. Stays build-only. The Geneva and illustration clearance gates below remain open.

## Historical inventory · W26, 2026-12-17

Scope: 14 tracked JPEGs under music-worship-arena/music; exact inspected source HEAD 9c710eadbd9b548354cc59ef3d15e35af0130e7a. Excludes internal screenshot gallery, shared fonts/icons, inline SVG educational diagrams and unimplemented audio. Inventory is not publication approval. All 14 files decoded, each had at least one source reference by filename; image references in series config include the native Justin cover. No new visual asset imported.

## Identity and provenance inventory

| Asset | Actual pixels | Bytes | Recorded provenance | SHA-256 |
|---|---:|---:|---|---|
| `img/choir.jpg` | 1408x768 | 314915 | Generated illustration (department record) | `4f9908b23250c0e3629457a69ce6a44420f98f5cbc863a103c70335092f3a688` |
| `img/cover-iustin.jpg` | 1376x768 | 107512 | Generated illustration (department record) | `1986d4154dcca661c7fb72affe9640eafa3225e022e7c1abbaaf4cd1d8d87131` |
| `img/hero-organ-og-1200x675.jpg` | 1200x675 | 268330 | OG derivative of img/hero-organ.jpg | `5430ddf6fbd4a37617d3ce86465af32ddf767c5b612bc74b41bbbce44972e56e` |
| `img/hero-organ.jpg` | 1408x768 | 256342 | Generated illustration (department record) | `90d35945761ecf73ff2c9c56cdf24fa5166caf4b21ea0dbcf7222166a62c1913` |
| `img/modern.jpg` | 1408x768 | 157127 | Generated illustration (department record) | `550ee6544962269514d03575d549f67667eec9782f5a2b00167db80b8fba85de` |
| `img/ot-instruments-og-1200x675.jpg` | 1200x675 | 268384 | OG derivative of img/ot-instruments.jpg | `660f410ca5f728028e9531f3e4cc0dc5f5ed19dc98db6564e25b43c3dc1e443d` |
| `img/ot-instruments.jpg` | 1408x768 | 255970 | Generated illustration (department record) | `2b41d7c2b946203d936c78172b537046e9993e94f4c28ffe797b490bd4c723ea` |
| `img/psalms.jpg` | 1408x768 | 358595 | Generated illustration (department record) | `7c6c53b8bdce6255a809679df21a36265fb93267c9c3556c3a4aaa8341fca763` |
| `img/scores.jpg` | 1408x768 | 244129 | Generated illustration (department record) | `8162aed966fe1bd87ca741b254bc4a5662566aa100ed2be1da5c81b750ac28d0` |
| `psalms/img/genevan-psalter-1562-psalm-1.jpg` | 1000x1563 | 187304 | Archive scan | `c849eb9a0a53f3ab89a2c37608849c5f648891ff6b5affeac8f0b4adf0f3438c` |
| `psalms/img/press-type.jpg` | 1408x768 | 171525 | Generated illustration (department record) | `48acab4e9bcdc3adc241e7e73b598e3ed78b6cf7845e6c9d3840d27ae3f3a63b` |
| `psalms/img/printed-psalter-og-1200x675.jpg` | 1200x675 | 422171 | OG derivative of psalms/img/printed-psalter.jpg | `3b642985379556f3243cd4911fe0e6e53dbbc4695ea9a486e5063202eb927948` |
| `psalms/img/printed-psalter.jpg` | 1408x768 | 429322 | Generated illustration (department record) | `46cdee460c547af943d3e476d96875b964031d79b21cef3f7ef5e6473a89dd7a` |
| `psalms/img/woodcut-singers.jpg` | 1408x768 | 457882 | Generated illustration (department record) | `ed1e4263b117f6d147a939ef102daa9b888d9b336cfb75bcf94ddbd3e789a774` |

## Source references and most recent asset commit

- `img/choir.jpg` ? `67180658847768098a9d5b7bba3f195d3e7f8c1e`; `music-worship-arena/music/index.html`.
- `img/cover-iustin.jpg` ? `8b74a6f5a0f3cc095fba2cc3c0fceb0f00389151`; `src/components/music-native-preview/series/musicSeriesConfig.ts`.
- `img/hero-organ-og-1200x675.jpg` ? `c0773aacd2f7de8350a2ff1ef9a9e33a67269ae8`; `music-worship-arena/music/index.html`.
- `img/hero-organ.jpg` ? `67180658847768098a9d5b7bba3f195d3e7f8c1e`; `music-worship-arena/music/index.html`.
- `img/modern.jpg` ? `67180658847768098a9d5b7bba3f195d3e7f8c1e`; `music-worship-arena/music/index.html`.
- `img/ot-instruments-og-1200x675.jpg` ? `c0773aacd2f7de8350a2ff1ef9a9e33a67269ae8`; `music-worship-arena/music/ot/index.html`.
- `img/ot-instruments.jpg` ? `67180658847768098a9d5b7bba3f195d3e7f8c1e`; `music-worship-arena/music/index.html`, `music-worship-arena/music/ot/index.html`.
- `img/psalms.jpg` ? `67180658847768098a9d5b7bba3f195d3e7f8c1e`; `music-worship-arena/music/index.html`.
- `img/scores.jpg` ? `67180658847768098a9d5b7bba3f195d3e7f8c1e`; `music-worship-arena/music/index.html`.
- `psalms/img/genevan-psalter-1562-psalm-1.jpg` ? `06201f51ab60f6de1973c30fe5298eb911cbebab`; `music-worship-arena/music/psalms/index.html`.
- `psalms/img/press-type.jpg` ? `67180658847768098a9d5b7bba3f195d3e7f8c1e`; `music-worship-arena/music/psalms/index.html`.
- `psalms/img/printed-psalter-og-1200x675.jpg` ? `c0773aacd2f7de8350a2ff1ef9a9e33a67269ae8`; `music-worship-arena/music/psalms/index.html`.
- `psalms/img/printed-psalter.jpg` ? `67180658847768098a9d5b7bba3f195d3e7f8c1e`; `music-worship-arena/music/psalms/index.html`.
- `psalms/img/woodcut-singers.jpg` ? `67180658847768098a9d5b7bba3f195d3e7f8c1e`; `music-worship-arena/music/psalms/index.html`.

## Archive scan: bibliographic and rights witness

- Les Pseaumes, Clement Marot and Theodore de Besze; Geneve, Thomas Courteau for Antoine Vincent, 1562; Bibliotheque de Geneve, BGE Cth 2188 BGE Bb 1940.
- Official record: https://www.e-rara.ch/gep_g/content/titleinfo/1751546 ; DOI https://doi.org/10.3931/e-rara-5796 ; institutional record independently rechecked 2026-12-17: Public Domain Mark, free download, source acknowledgement and notification/voucher requested by holding institution.
- Terms: https://www.e-rara.ch/wiki/termsOfUse?lang=en ; official manifest https://www.e-rara.ch/i3f/v20/1751546/manifest (Public Domain Mark).
- Historical CANTUS receipt in README section 14 records retrieval 2026-12-15, frame 37 https://www.e-rara.ch/i3f/v20/1751546/canvas/13832128 ; source https://www.e-rara.ch/download/webcache/1000/13832128 ; 187304 bytes and exact SHA-256 in inventory. Current bytes and dimensions match this receipt; last asset commit 06201f51ab60f6de1973c30fe5298eb911cbebab. No local edit to archive file.
- Fresh external byte retrieval from the Windows host returned HTTP 403; new direct comparison with remote image is NOT certified. The catalogue/manifest licence and metadata were separately accessible. Historical byte receipt is preserved rather than misrepresented as new retrieval.
- Current PSALMVS markup includes author/title, date, holding institution, shelfmark, Public Domain Mark, frame number and DOI. It links the title page as a secondary reference. Institutional notification/voucher has NOT been sent; keep gate open until the approved public address exists and responsible owner handles the request. Do not send an unpublished preview address as publication evidence.

## Generated artwork and derivatives

Ten source illustrations are classified as generated according to department README W05 and historical Arena records, not individually certified generation logs. The three OG derivatives are identified by their source filenames and W18 implementation receipt; they are not independent historical artifacts. Exact provider, generation project/session, and applicable output rights are not recovered for each illustration. Confirm these before public acceptance; do not infer rights from file existence or lack of a watermark. The decorative hover image has empty alt by design; check context in final visual/a11y review. The JPEG natural sizes differ from some HTML width/height declarations: home hero, OT and PSALMVS have intentional CSS aspect-ratio/object-fit cover treatments. This inventory records actual decoded sizes, not a finding of a visible regression. Do not change cropping or dimension attributes without before/after evidence.

## Disposition

Local inventory and archive record identity: PASS. Historical generated classification: documented, not full per-image rights provenance. Final asset-rights acceptance: OPEN (provider records, archival notification, editor/owner visual and source acceptance). Other release gates in the department README remain open. No new public routes, no removal of noindex, no publication.
