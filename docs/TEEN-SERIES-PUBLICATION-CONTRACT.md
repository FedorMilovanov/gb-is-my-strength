# Family studies — publication contract (3+4)

## Editorial direction HOLD — independent studies (owner, 2026-11-23)

**Current SYSTEM candidate #2368: Draft / release HOLD.** The seven-step design is superseded by W25's 3+4 implementation. Preserve the existing published routes; this candidate is not evidence of a new production release. The earlier decisions and research are retained in `TEEN-ADULT-EDITORIAL-RECONCILIATION.md` and Git history.

The editorial direction is **one site section with independent, situation-based studies**; there is **no two-volume biography**, no thesis that a troubled teenager necessarily grows into a conflicted adult, and no mandatory cross-series “next step”:

- **Section / editorial umbrella (proposed display):** «Родители и дети: трудные вопросы». This includes difficult but ordinary questions of growing up and generational understanding, not only sin, conflict or failure.
- **Study A (existing, narrow by design):** «Подросток за кадром», three articles: how double life develops in a Christian household → how parents respond after discovery → the local church's responsibility. The study is *specifically* about concealed serious sin, conscience, truth, grace and safety; it does not claim this is true of every teenager. Parents' faith does not regenerate their children automatically, but hearing Scripture entails moral responsibility; avoid guessing individual salvation or treating a cultural taste as sin.
- **Study B (separate readership and thesis; display-name review):** the earlier working title «Взрослые дети и родители: отношения и ответственность» is **too narrow as an umbrella for the transition of growing up**. Proposed broader display wording: «Когда дети взрослеют: отношения, границы и ответственность». This is an editorial candidate, **not** approval to rename individual MDX titles, canonical routes or Reader configs. The four existing articles have concrete adult-life emphases: becoming legally adult and the changing form of parental authority (foundation); co-residence and shared resources; conflict-related departure/contact and possible restoration (specific difficult case); an adult daughter's marriage choice and paternal involvement (specialist study). Their moral and relational questions often arise before eighteen, but their legal assumptions and adult agency must **not** be projected automatically onto minors. Conversely, these studies must not imply that growing up is always crisis, rebellion or concealed sin. All four remain independently selectable by situation, not mandatory sequential stages or a sequel to teenage double life.
- **Future card ONLY, not an article or live route:** «Родители и подростки: когда поколения не понимают друг друга». Teaser: «Родители выросли в другом мире — с другими привычками, музыкой, способами общения и представлениями о досуге. Как услышать подростка, отличить реальные нравственные опасности от непривычных интересов и сохранить уважительный разговор, не выдавая вкусы своего поколения за Божьи заповеди?» State: «В планах». **Do not frame this card around whether a child shares a parent's faith.** No publication date, reading time, link to empty route, sitemap entry, or Reader progress.
- **Cross-study navigation:** model “другая ситуация” and “подробное разъяснение” as meaningful relations, projected from existing canonical relation owners where possible; do not duplicate manually worded “Читайте также” across MDX, and do not introduce a cross-series next-step link. Each study has its own TOC, ordering and truthful progress.
- **Reader compatibility:** the shared engine still forbids `coreSequence` together with `shape: 'book'`. Use the two typed configs in `teenSeriesConfig.ts`, not a separate runtime. Preserve all seven canonical article URLs, 181 historical explicit IDs and related deep links, annotations, bookmarks, TTS, print, mobile accessibility, Pagefind, metadata and search discovery. Position in a study is **not** proof of completion.
- **Editorial scope:** retain good prose and exegesis; do not rewrite or shorten seven articles merely to fit the umbrella. Check genuinely duplicated arguments and inaccurate labels separately with current MDX owners. A title/teaser decision does not itself change the content of the original study.
- **Release HOLD:** candidate #2368 stays Draft until exact integrated-head checks, shared Reader compatibility, visual/browser evidence and editorial release authorization are complete. Do not transplant green checks from another SHA.
- **Independent emotional letter (#2377), W50:** «Личное обращение» is an unnumbered typographic flagship card between the existing hero and «Три исследования», not an introduction, part 0/IV, required stage or adult topic. One resolver consumes the canonical article and route ownership; DEV draft preview is inert/no href and Pagefind ignored, production hides it entirely until separately approved atomic publication. After approval the same resolved published state supplies card and CollectionPage.hasPart. Preserve I–III, 3+4 and progress; no separate JS runtime. Author owns draft text; future constructive cycle remains independent.

## Current canonical topology

One shared landing `/podrostok-za-kadrom/` contains two clearly separated groups, derived from the existing typed configs.

| Group | Display mark | Slug | Reading time |
| --- | --- | --- | ---: |
| Teen trilogy | I | `podrostok-za-kadrom-dvoynaya-zhizn` | 32 min |
| Teen trilogy | II | `podrostok-za-kadrom-roditelyam-posle-razoblacheniya` | 43 min |
| Teen trilogy | III | `podrostok-za-kadrom-chto-delat-tserkvi` | 39 min |
| Adult studies | ОСНОВА | `sovershennoletie-roditelskaya-vlast-chto-menyaetsya` | 35 min |
| Adult studies | ДОМ | `vzroslyy-rebenok-doma-dengi-pomoshch-posledstviya` | 36 min |
| Adult studies | УХОД | `vzroslyy-rebenok-ushel-kontakt-pokayanie-vozvrashchenie` | 37 min |
| Adult studies | БРАК | `vzroslaya-doch-otets-brak-soglasie-granitsy-vlasti` | 42 min |

`teen-double-life`: ordered I → II → III, 114 minutes in current metadata, with cumulative offsets 0/32/75.

`adult-children-family`: four independently selectable topics with label marks, article-local progress (offset 0; total equals the individual reading time). In-group previous/next links are navigation, not mandatory stages. No cross-group series-next edge, no seven-step sequence, no combined progress. The reading times above are current metadata, not a new measurement.

The shared landing CollectionPage JSON-LD enumerates all seven visible articles exactly once, without implying a seven-step progression. The release contract checks rendered JSON-LD and canonical deep links. The earlier I–VII terminology in the historical reconciliation ledger records provenance only.

## Shared reader engine

Use the existing shared reader platform and `SeriesReaderChrome`; do not create a teen-specific parallel runtime.

Expected shared capabilities:

- theme and reader preferences;
- article progress;
- in-article search;
- TTS;
- print;
- bookmarks/highlights/notes;
- Bible/glossary tooltips;
- share;
- image viewer;
- keyboard/focus management and mobile sheets.

Teen-specific code should be configuration/presentation only unless a proven shared-engine defect requires a separately owned shared repair.

### Quiz

Initial publication contract: **quiz disabled** (`quiz: []`). Do not use cross-part fallback questions or score-style gamification for sexual sin, coercion, repentance, abuse, or family crisis. Any future learning surface requires an explicit pastoral-reflection design review.

## Published indexing boundary

`contentStatus` is editorial metadata, not the sole Astro publication gate. In the admitted production state every article MUST preserve:

- `draft: false`;
- `noindex: false`;
- `sourcesRequired: true`;
- a registered production article route;
- series landing/discovery projection;
- sitemap/feed/search publication according to route policy.

A future temporary withdrawal or `noindex` change must be performed coherently across the same canonical frontmatter, route/search policy and discovery owners; route-local overrides must not silently defeat canonical metadata.

## Publication metadata

Before indexability, each article must have an authoritative publication projection for:

- series identity;
- canonical URL;
- related/cross-series links where editorially justified;
- final publication and modification dates;
- OG image + OG alt;
- Article/WebPage/BreadcrumbList structured data;
- author/editor identity;
- Pagefind/search metadata;
- feed/sitemap membership.

The series registry, TypeScript configs, frontmatter projection, route profiles, landing groups and within-group navigation must agree on all seven slugs and their group membership. No cross-group prev/next chain. Old slug/route and OG asset names are stable identifiers and must not be renamed to mirror display marks. A valid registry on one side is not sufficient if another projection disagrees.

## Scripture references and glossary

This series is Scripture-first. Plain textual citations must not be assumed to become interactive automatically. Publication QA must verify that intended Bible references use the current Bible-reference owner/markup and current tooltip runtime. Do not create a second regex-based tooltip engine and do not restore legacy reference markup.

Glossary hydration must remain selective. Candidate terms require an editorial decision (`GLOSSARY`, `EXPLAIN INLINE`, or `COMMON WORD`) before adding entries. High-value candidates include regeneration, sanctification, conscience, repentance, apostasy, total depravity and means of grace.

## Media contract

Draft admission does not require images; publication does.

The release needs a deliberate media package with:

- hero/inline media chosen for editorial value rather than decoration;
- provenance and rights record;
- intrinsic dimensions;
- responsive derivatives/crops;
- useful alt text and captions;
- separate social/OG suitability check.

For this subject, do not use sexualized teen stock imagery, clickbait bedroom/phone imagery, pseudo-documentary AI depictions of minors, or identifiable minors in sensitive contexts without a strong documented basis.

Prefer conceptual/editorial imagery that communicates secrecy, truth, family, boundaries, conscience, church, responsibility or restoration without eroticizing the subject.

## Reader-facing language

Internal production language must not leak into published prose. Replace phrases such as `Этот draft...`, raw HOLD/P0/P1 labels, research-chain instructions and internal operator shorthand with reader-facing epistemic language while preserving the underlying guard.

## Everyday family life — bounded editorial allocation

An editorial audit identified a real gap between extensive crisis/jurisdiction analysis and everyday family culture. Do not create a surprise new core chapter or duplicate the Reader series rail. Preserve the independent adult-study topics, stable canonical routes, historical anchors and each article's thesis:

- **ОСНОВА — adulthood and authority:** four relations (father/son, mother/son, father/daughter, mother/daughter) as non-exhaustive pastoral illustrations; transition from command to mature counsel; dangers of treating an adult child as a substitute spouse; parental example of apology, mutual respect and care for their own parents.
- **ДОМ — adult still at home:** ordinary hospitality, respectful speech, shared meals, gratitude, body/room privacy and non-shaming clothing conversations; distinguish direct moral commands from negotiable household conventions; conversation and open presence rather than habitual surveillance; housing/tenancy law remains jurisdiction-dependent.
- **УХОД — adult who left:** preserve the specific departure/contact/repentance/reconciliation arc. Link back to the authority/home studies where ordinary domestic culture is context; do not copy their full sections into this chapter.
- **БРАК — adult daughter, father and marriage:** why deserved parental trust is built before courtship; respectful, non-coerced warmth and daughter’s control of physical boundaries; example of how parents treat each other; moral modesty and legitimate personal taste without an invented dress-length law or blaming women for another person’s conduct.

Every substantive addition must say what is **direct scriptural teaching**, what is **prudential inference** or analogy, and what is a **mutual household agreement**. Scripture context matters: Prov. 27:23 concerns stewardship of flocks, not parental access to private messages; Titus 2:3–5 teaches older women mentoring younger women, not sole custodianship of a daughter's appearance; 1 Tim. 2:9–10 addresses godly modesty and good works, not a universal measurement chart. No claim that warm fatherhood guarantees immunity to predatory conduct, or that failure to follow household etiquette is invariably a named sin. Safety exceptions for abuse, intimidation and minors must remain visible.

Use targeted, proportionate insertion into the assigned article-owner PR; avoid bulk importing long sample paragraphs or changing headings/anchors needlessly. Re-check the live Scripture index after adding verse references and rerun exact-head source, rendered Reader, TTS and print gates. A separate companion article could be considered *later* only with an independent thesis, not as a substitute for closing this series.
## Safeguarding boundary

Where the article discusses coercion, sextortion, grooming, threats, non-consensual intimate-image sharing or immediate danger, the final article must distinguish ordinary pastoral/parental discipline from a safeguarding situation. The guidance should be jurisdiction-neutral unless a jurisdiction is explicitly sourced.

`ALLOW CONSEQUENCES != ENGINEER MISERY` and pastoral accountability must never become a rationale for withholding necessary protection from coercion or abuse.

## TTS / print / accessibility gates

Post-release changes must continue to verify in the rendered DOM, not just source:

- TTS reads the article body but does not continue through long source machinery or hidden UI unless intentionally requested;
- print hides fixed bars, overlays and interactive-only controls while preserving title, body and sources;
- 320/360/390/768/1024/1440 px layouts have no clipping/overlap;
- iOS safe-area and virtual-keyboard states do not cover controls;
- Tab/Shift+Tab/Escape/focus return work for sheets/tooltips;
- touch targets are usable without hover;
- 200% zoom/reflow works without horizontal scrolling;
- reduced-motion preferences are respected;
- long DOI/URL/source strings wrap safely;
- copy/paste does not inject tooltip chrome;
- selection/highlight and tooltip interactions do not fight;
- deep links to headings survive reload/back navigation.

## Atomic publication transaction — historical release shape

The initial release was intentionally treated as one transaction after content admission. Any future change that crosses these same owners should preserve that atomicity:

1. series configuration and parity contract;
2. landing and article routes;
3. page ownership/route profiles;
4. frontmatter publication metadata;
5. Bible/glossary markup pass;
6. media/OG/provenance package;
7. search/sitemap/feed discovery;
8. final indexability change (`draft/noindex`);
9. desktop/mobile/a11y/TTS/print/browser evidence.

Do not split indexability from discovery in a way that can expose a half-published series.

## Current concurrency boundary

Post-release work must respect the live shared-file/ownership guards. Do not mutate release/security infrastructure, route ownership, discovery registries, shared reader runtime or the seven MDX files from overlapping active lanes. Prefer narrow current-main successors and explicit ownership transfer over reviving stale pre-release branches.
