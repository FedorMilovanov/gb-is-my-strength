# PDF Publishing Quality Engineering — Wave 16
## Claim-to-source verification, bibliographic identity, provenance and publication status

Date: 2026-12-02.

## Operational record

- Mode: FAST — research and documentation only.
- Existing lane: PR #2409, branch `research/pdf-publishing-qa-wave4-20261201`; no new agent, branch or competing owner.
- Research branch head before this wave: `5fa0253f421da94c784747570cc710eed7703a5c`.
- Main/production reference inspected: `c2170148a506bf8ddfc0e01fcddede7ca6e59c3c`.
- Allowed changes: this Wave 16 report, research index and research PR description/comment only.
- Prior-wave deduplication: Waves 4–13 and all existing PR #2409 conversation comments.
- Result: **53 new unique source URLs**. No duplicate URL was retained.
- Production boundary: no site content, runtime code, CSS, PDF renderer, font, dependency, build workflow or production test changed.

## Executive decision

**Do not build a new citation-verification platform. Operationalize the editorial source policy that already exists.**

The project already has a strong source identity registry and a clear editorial rule: a claim must be connected to the exact source, edition/object, locator and surrounding context, with the permitted inference and attribution level made explicit. The missing layer is a human-reviewed, claim-specific evidence record. URL availability, DOI metadata matching and schema-valid JSON cannot establish that a source actually supports the sentence attributed to it.

The practical pilot below found a real public-facing attribution mismatch and several source-locator anomalies. This is sufficient evidence that the gap matters; it is not a reason to add a crawler, database, external API dependency or new PDF renderer.

## 1. Existing project capability and the actual gap

### Already present

- `docs/EDITORIAL-SOURCE-POLICY.md` already defines the source-to-claim chain and rejects unsupported attribution.
- `scripts/source-link-audit.js` checks external-link availability, HTTP response/redirect behaviour and transport-level problems. It answers “can this URL be reached?”, not “does this document support this claim?”
- `scripts/sources-hygiene.js` protects public output from internal research/OCR/source paths. It is a publication-boundary check, not a content verifier.
- `data/nagornaya/source-registry.schema.json` and `data/nagornaya/source-registry.json` already model requested/resolved URL, exact object, fallback, author, title, publication, volume/issue/year, cited pages, extraction method, last check, claim IDs, source role, attribution level, supports/does-not-support, status and annotation.
- `scripts/nagornaya-source-registry-test.js` checks the registry structure and its declared relationships.
- `scripts/nagornaya-source-integrity-regression-test.js` protects source identity, public links and selected author/institution boundaries.

### What is not yet demonstrated

The tests verify that the registry *declares* a source as supporting a claim. They do not read the PDF and independently establish that the wording of that claim follows from the source. The current schema also has no first-class per-claim evidence check or separate mapping between a journal's bibliographic page range and a PDF leaf index/printed page label.

That is a real distinction:

| Control | What it proves | What it does not prove |
|---|---|---|
| HTTP/link audit | URL resolves and transport behaves acceptably | The source is authentic or relevant |
| DOI/ISBN/ISSN lookup | Bibliographic object identity is plausible | The source supports the claim |
| File SHA-256 | Which exact downloaded file was reviewed | That the file is authoritative or accurate |
| Page locator | Where a passage appears in a particular object | That the passage means what the paraphrase says |
| `supports` array | Editorial declaration of a relationship | Independent semantic verification |
| Human contextual review | Whether the source supports the claim as worded | The theological truth of the claim itself |

**Decision:** keep all current checks. Add a lightweight evidence-review record only for high-impact claims, quotations, contested interpretations and author/institution attributions. Do not duplicate the source registry.

## 2. Three-source pilot: public Nagornaya series / TMSJ

I inspected the public source list, the public Part IV article, the current source registry and the exact publisher PDFs for Donald E. Green, Robert L. Thomas and Stephen J. Nichols.

### 2.1 Donald E. Green — a confirmed attribution mismatch

**Bibliographic identity:** Donald E. Green, “Evangelicals and Ipsissima Vox,” *The Master's Seminary Journal* 12/1 (Spring 2001), cited by the series as pp. 49–68. Publisher PDF: `https://tms.edu/wp-content/uploads/2021/09/tmsj12d.pdf`.

The source's abstract and conclusion criticize the broad arguments then advanced by evangelical proponents of `ipsissima vox`. Green argues that the analogy with Thucydides fails to account for inspiration and John 14:26, and says proponents have conceded too much ground. His conclusion calls for them to account for John 14:26 or explain why it is not pertinent.

**The source supports:** “Green criticizes broad `ipsissima vox` arguments and argues that the inspiration of the Gospel writers and John 14:26 must be addressed.”

**The source does not establish:** “Green positively advocates the narrower `ipsissima vox` model adopted by this series.”

The current public Part IV uses Green's paper as the footnote for the series' narrow formulation. The registry also declares `green-ipsissima-vox-model` as a high-confidence claim worded “Green argues for a constrained use of ipsissima vox…”. That is too strong as an attribution to Green.

There is a second, more explicit conflict:
- the registry marks `tms-institutional-ipsissima-vox-position` as unsupported and lists it in the Green source's `doesNotSupport`;
- the source list publicly says a TMSJ article represents the named author's argument and publication venue, not automatically the official position of TMS;
- nevertheless, the glossary in `NagornayaChast4MainShell.astro` describes `ipsissima vox` as “Допустимая в TMS — но в строгих границах.”

The regression test bans several institutional-overreach phrases but does not catch that exact glossary statement. The registry and public prose therefore disagree.

**Recommended editorial correction — not applied in this research wave:**
1. Attribute to Green only the critique he actually makes: the weakness of the broad Thucydides analogy and the need to account for inspiration/John 14:26.
2. Present the series' narrow formulation explicitly as the series' own theological synthesis, not as Green's endorsement.
3. Remove or independently source the institutional phrase “Допустимая в TMS”. A faculty author's journal article is not an official institutional statement.
4. Keep the existing source-role distinction; strengthen the regression test to cover the exact glossary phrase and the unsupported institution claim.

This is a source-attribution finding, not a judgment that the series' theological conclusion is false.

### 2.2 Robert L. Thomas — broadly supported, but preserve the full target

**Bibliographic identity:** Robert L. Thomas, “Evangelical Responses to the Jesus Seminar,” *The Master's Seminary Journal* 7/1 (Spring 1996), cited as pp. 75–105. Publisher PDF: `https://tms.edu/wp-content/uploads/2021/09/tmsj7d.pdf`.

The source supports the summary that Thomas critiques the Jesus Seminar and historical-critical reconstructions. The important nuance is that he also criticizes evangelical respondents who, in his assessment, use substantially similar historical-critical assumptions. A short source note that mentions only the Seminar is not false, but it is incomplete. Preserve both targets in a more exact summary.

### 2.3 Stephen J. Nichols — broadly supported, with a needed qualification

**Bibliographic identity:** Stephen J. Nichols, “The Dispensational View of the Davidic Kingdom,” *The Master's Seminary Journal* 7/2 (Fall 1996), cited as pp. 213–239. Publisher PDF: `https://tms.edu/wp-content/uploads/2021/09/tmsj7h.pdf`.

The source supports a critique of progressive dispensational conclusions about the Davidic kingdom and the Israel/church distinction. It is not a blanket rejection of every contribution from progressive dispensational writers: Nichols acknowledges some useful aspects of their expanded hermeneutical method while disputing that this method requires the “already/not yet” conclusions. The source annotation should preserve that qualification.

### 2.4 PDF locator anomalies — keep citation pages and digital leaves separate

The three publisher-supplied PDFs do not map cleanly to the bibliography's cited page ranges:

| Article | Bibliographic range used by the source list | Retrieved PDF | Last visible printed page label |
|---|---:|---:|---:|
| Green | 49–68 | 21 leaves | 69 |
| Thomas | 75–105 | 30 leaves | 104 |
| Nichols | 213–239 | 26 leaves | 238 |

The cause is unresolved. It may concern the original journal pagination, the digital scan/package or the publisher's page-range metadata. Do **not** silently rewrite the bibliography to match the last visible PDF leaf, and do not assume the PDF leaf index is the printed page number.

For a claim-level locator, retain both:
- the bibliographic citation range as published by the journal;
- the exact PDF leaf index, visible page label, section heading and paragraph/context anchor.

For Green, the last PDF leaf is labelled 69 although the official cited range ends at 68. For Thomas and Nichols, the final visible label is one below the cited range. Until an independent issue copy or authoritative issue contents page resolves the discrepancy, mark the locator as anomalous rather than inventing a corrected range.

### Pilot result

This small pilot is not a statistical sample of the whole site. It demonstrates three different outcomes:
- one author-attribution claim is overstated as worded;
- one claim is broadly correct but loses a material part of the author's argument;
- one claim is broadly correct but needs a qualification to avoid caricature;
- all three digital PDFs need a separate page-label locator.

A URL/DOI checker would not have found the Green attribution problem. A registry schema test alone did not catch it either.

## 3. Recommended source-to-claim verification model

Use four independent layers. Do not collapse them into one “verified” boolean.

### A. Bibliographic identity

Record the canonical citation and the identifiers that actually exist:
- DOI, ISBN, ISSN, OCLC number, LCCN or archive/shelfmark identifier;
- author/editor and authority identity;
- title, publication, edition, publisher, volume, issue, date and cited page range;
- metadata provider, record URL, retrieval date and provider record/version when available.

Priority:
1. Publisher's official title page, issue contents and maintained landing page.
2. DOI registration metadata (Crossref or DataCite) when the work has that DOI.
3. Library authority/catalogue metadata (Library of Congress, WorldCat when entitled) for author/title/edition disambiguation.
4. ORCID/ROR only for person/institution identity resolution.

No DOI is not a defect. Historical books, older journal articles, archival documents and some theological publications may have no DOI. Never invent one or force every source through Crossref.

### B. Exact digital object

For an external PDF or scan, record:
- requested URL and final resolved URL;
- MIME type and byte length;
- SHA-256 of the exact downloaded file;
- PDF page count;
- extraction/rendering method and retrieval timestamp;
- archive/fallback object if the publisher changes or removes the file.

A file hash fingerprints the object reviewed at that time. It does not prove the object is authoritative, complete or accurate.

### C. Claim evidence

For every high-impact claim, record:
- atomic claim text (one factual assertion per record);
- attribution layer: primary source, named author, editor, institution or this series;
- source ID and exact locator;
- surrounding context, not only an isolated sentence;
- relation: `direct-support`, `partial-support`, `context-only`, `contradicts`, `does-not-support` or `not-assessed`;
- a concise evidence note and any limitation;
- reviewer and review date.

A source may support one claim and contradict another. A high-level `supports` array should remain a summary, not substitute for the evidence check.

Do not mirror complete copyrighted PDFs or books into the registry. Keep a precise locator, short editorial note and optional excerpt fingerprint. Any quotation retained in the public article still needs the applicable rights and quotation review.

### D. Publication status and rights

Keep these independent from semantic support:
- corrections, retractions, withdrawals, expressions of concern and version relations;
- source/metadata update date;
- reuse rights for the text, PDF and any embedded image.

A DOI status, Crossmark signal or licence record does not decide whether a claim is true or whether the source supports it.

## 4. What external registries can and cannot do

| Service/standard | Useful for | Not a substitute for |
|---|---|---|
| Crossref | DOI metadata, references deposited by publishers, Crossmark/update relations | Reading the source or verifying a paraphrase |
| DataCite | DOI metadata, version relations, metadataVersion and provenance activities | Content-version proof or theological review |
| ORCID | Disambiguating people and tracing who asserted a work on a record | Independent proof of authorship |
| ROR | Disambiguating research organisations and affiliation strings | Proof that an institution endorses a paper |
| Library of Congress/MARC | Author authority, edition/manifestation metadata and provenance of catalogue assertions | Primary textual evidence |
| ISBN | Identifying a monographic product/edition and format | Exact copy, page or claim |
| ISSN | Identifying a serial title | Article-level identity by itself |
| WorldCat/OCLC | Secondary library catalogue and edition matching when access is available | Unrestricted public metadata service |
| NISO CREC | Standardised communication of retraction/removal/EoC status | Deciding whether a work deserves retraction |
| COPE/ICMJE | Editorial process guidance for publication-status concerns | General-purpose claim checking; ICMJE is medical-journal scoped |
| W3C PROV-DM | Conceptual model for entity/activity/agent provenance | Need for a full provenance graph in this site |
| JATS 1.4 | Structured citation and related-article interchange | A new runtime content model or PDF renderer |

### Specific operational caveats

- **Crossref/Crossmark:** Crossmark is optional and depends on publisher participation and deposits. Its presence does not itself guarantee that a particular downloaded copy is current; absence does not prove that no correction exists. Check the publisher's landing page/update notice as well. `GetResolvedRefs` is a member service, not a universal open citation-validation endpoint. Crossref's metadata matching is metadata matching, not full-text claim verification; treat suggested matches as candidates.
- **DataCite:** the public API exposes Findable DOI records. Registered records may be hidden from the public API. The `metadataVersion` and Activities API track changes to the DOI metadata record, not necessarily changes to the underlying content. A public API miss is therefore not proof that a DOI never existed. The current documented REST API is v2; v1 endpoints are deprecated.
- **ORCID:** an assertion can be entered by the researcher or added by a trusted system. ORCID distinguishes the source that added the item from the assertion origin that connected the researcher to it. An ORCID work import may prefill metadata; ORCID itself instructs users to inspect it.
- **ROR:** the May 2026 single-search affiliation strategy reports 97% precision and 72% recall. Use the documented `chosen:true` indicator when present; never select the top score or first result automatically. Unmatched/ambiguous affiliations require human review.
- **Library of Congress:** MARC 21 Authority Update 43 is dated November 2026. Its Appendix H and the Bibliographic format's Appendix J describe data-provenance subfields. This is a useful conceptual precedent for provenance, not a requirement to migrate the website's content into MARC.
- **ISBN/ISSN:** the ISBN Users' Manual is the seventh edition (the English manual page was last updated in 2018); ISBN identifies a publication product/format, not a particular scan or its page contents. ISSN identifies a serial title; full ISSN Portal access and API services have subscription boundaries.
- **OCLC:** WorldCat Search API v1 support ended on 31 December 2024. V2 exists, but OCLC documents WSKey/OAuth and institutional eligibility. The current project has no demonstrated need or entitlement that justifies an OCLC dependency.
- **NISO CREC:** RP-45-2024 is the most useful status-metadata reference in this wave. It standardises how retractions, removals and expressions of concern are communicated; it does not make editorial decisions.
- **COPE/ICMJE:** the COPE flowchart in this wave is Version 3 (March 2025) for duplicate-publication investigations. ICMJE's recommendations are medical-journal guidance and should be treated as a pattern, not a universal theological-publishing rule.
- **JATS/PROV:** use only if a future archive/export requirement justifies structured interchange. Do not convert existing articles or replace the current publishing pipeline.

## 5. Minimal review workflow

1. **Atomise:** split compound sentences into individually testable claims.
2. **Classify:** mark whether the statement is the author's view, an institution's official view, the series' synthesis or a direct primary-source fact.
3. **Identify:** establish the exact work, edition, publisher, version and identifiers.
4. **Acquire:** inspect the publisher/holding-institution object; fingerprint the exact file when a downloadable object is involved.
5. **Locate:** record bibliographic pages and digital leaf/page labels separately, plus heading and context.
6. **Read:** inspect the surrounding paragraph/section and relevant counterevidence.
7. **Classify relation:** direct support, partial support, context only, contradiction, no support or not assessed.
8. **Check dependence:** determine whether two apparently independent citations merely repeat the same source, press release, translation or secondary quotation.
9. **Check status/rights:** correction, retraction, version, licence and permission are separate gates.
10. **Review:** a human reviewer signs off on the evidence note and attribution level.
11. **Publish:** use the existing pinned citation/typography pipeline; do not let metadata services silently rewrite article prose.

### Suggested evidence-review record (proposal only)

If a later production task demonstrates recurring need, add an optional per-claim record without breaking the existing registry:

```json
{
  "claimId": "green-ipsissima-vox-model",
  "relation": "does-not-support",
  "attributionLayer": "named-author",
  "locator": {
    "bibliographicPageRange": "49-68",
    "pdfLeafNumber": 21,
    "printedPageLabel": "69",
    "heading": "Conclusion"
  },
  "evidenceNote": "The article criticizes broad proponents and requires them to address John 14:26; it does not explicitly endorse the series' narrow model.",
  "reviewer": null,
  "reviewedAt": null,
  "limitations": ["PDF page-label anomaly"]
}
```

This is a design sketch, not a production schema change or a completed human review record. pdfLeafNumber is one-based (21 corresponds to zero-based index 20); null reviewer and reviewedAt explicitly mean independent human adjudication is pending. The bibliographic range is the advertised citation, not independently reconciled against the printed issue. Do not add a mandatory field to all existing articles until a representative pilot proves that the model is stable and maintainable.

## 6. Machine/human boundary

### Safe to automate

- required metadata and identifier syntax;
- DOI/ISBN/ISSN format checks and metadata retrieval when available;
- metadata differences between the publisher page and registry;
- URL/redirect/TLS/content-type checks;
- exact file hashes, byte lengths and PDF page counts;
- citation duplicate candidates and possible edition mismatches;
- update/retraction relations when the publisher/registry has actually deposited them;
- presence of a human review record for claims designated high-risk.

### Must remain human-reviewed

- whether a source supports the claim as worded;
- whether a paraphrase preserves the author's scope and qualifications;
- whether a quotation is used in context;
- whether a statement is attributable to an author, editor, institution or series;
- whether two sources are genuinely independent;
- theological, historical or textual-critical conclusions.

AI may propose a discrepancy and point to a passage. It must not promote a claim to `supports` or `high confidence` without human review.

## 7. Complexity and maintenance decision

| Candidate | Value | Complexity | Ongoing burden | Decision |
|---|---|---:|---:|---|
| Manual evidence check for high-impact claims | Very high | Low–medium | Bounded editorial time | Adopt |
| Store digital PDF hash and dual page locator | High | Low | Low; recapture if file changes | Adopt when exact PDFs are reviewed |
| On-demand Crossref/DataCite lookup | Medium–high where DOI exists | Low | Low | Use selectively |
| ORCID/ROR disambiguation | Medium | Low | Low | Use only for ambiguous names/affiliations |
| Crossmark/CREC status checks | Medium for DOI journal articles | Low–medium | Periodic manual review | Selective |
| OCLC/ISSN bulk API integration | Low for current corpus | High | Subscription, credentials, API changes | Reject for now |
| JATS/PROV full migration | Low for current site goal | Very high | High | Reject |
| LLM-only source/claim certification | Unsafe | High | High false-positive/false-negative review cost | Reject |
| Global continuous citation crawler | Low incremental value | High | High and noisy | Reject |

No nightly or weekly crawl is justified. Recheck mutable status when preparing a new edition, republishing a DOI-bearing journal article or responding to a concrete correction concern. Historical monographs and stable archival objects need exact edition/provenance checks, not perpetual network polling.

## 8. Adoption decision and production boundary

### Useful now

- Keep the existing Editorial Source Policy.
- Use the manual claim-evidence protocol for controversial, high-impact and institutional claims.
- Preserve exact object hashes and dual locators for PDFs actually used as evidence.
- Keep DOI/ISBN/ISSN/ORCID/ROR fields optional and typed by identifier.
- Record correction/retraction status only where a publisher/registry provides evidence.

### Separate production follow-up, not part of this PR

1. Correct the Green attribution and the unsupported “Допустимая в TMS” glossary phrase, or provide an independent official TMS source.
2. Update the Green claim record so the author-level claim reflects the article's actual critique; keep the series' own position separate.
3. Add a regression assertion that specifically prevents the unsupported institutional phrase from returning.
4. Preserve the journal's official citation page ranges, but add PDF leaf/visible-page metadata where a reviewed object has a pagination anomaly.
5. Refine the Thomas/Nichols source notes to preserve their qualifications.

These are editorial changes to a public page and must be done in a separate production task with the usual visual/content review. This research wave does not edit them.

### Explicitly not authorised by Wave 16

- no production code or schema migration;
- no new API keys, API polling, service account or external dependency;
- no full-text ingestion or copyrighted-source mirroring;
- no automatic rewriting of claims or bibliography;
- no JATS/PROV runtime migration;
- no CSS, font, typography, margin, page geometry or PDF renderer change;
- no automatic publication or merge.

## 9. Next research order

After this high-return claim-verification wave:
1. **Wave 14 — lexicography:** audit public/explicitly licensed Greek and Hebrew lexical sources, editions, morphology and usage evidence; do not ingest proprietary BDAG/HALOT/Louw-Nida data.
2. **Wave 15 — patristic primary texts:** verify editions, translations, book/section locators and quotation chains.
3. **Wave 17 — AI editorial QA:** advisory-only checks for missing citations, scope drift and inconsistent terminology.
4. **Wave 18 — integration decision:** only one bounded POC if Waves 14–17 demonstrate a recurring need.

## Source register — 53 new unique URLs

Deduplicated against Waves 4–13 and all earlier PR #2409 conversation comments. URL uniqueness does not imply independent scholarship or data.

### Crossref: DOI identity, versioning and updates (10)

- [Version-of-record, preprint and update relations; separate notices for significant corrections/retractions](https://www.crossref.org/documentation/crossmark/version-control-corrections-and-retractions)
- [Crossmark scope and reader-facing status check](https://www.crossref.org/crossmark/)
- [How correction/retraction notices point back to the updated DOI](https://support.crossref.org/hc/en-us/articles/115000501246-Crossmark-registering-updates)
- [Crossmark coverage caveat: button presence is not itself proof of current status](https://support.crossref.org/hc/en-us/articles/115000110883-Crossmark-FAQ)
- [Crossmark is optional and applies to Crossref member-maintained content](https://www.crossref.org/documentation/crossmark/crossmark-terms/)
- [GetResolvedRefs scope and the member-only boundary for matched references](https://www.crossref.org/documentation/retrieve-metadata/retrieving-identifiers-for-deposited-references/)
- [Current Crossref metadata-matching initiative scope](https://www.crossref.org/community/special-programs/metadata-matching/)
- [2025 report on matching project progress and metadata enrichment](https://www.crossref.org/blog/highlights-of-a-very-busy-year-our-2025-annual-report/)
- [Reference matching error modes and empirical limits](https://www.crossref.org/blog/reference-matching-for-real-this-time/)
- [Crossref metadata enrichment: metadata-level matching, not full-text claim verification](https://www.crossref.org/blog/on-metadata-enrichment/)

### DataCite: DOI metadata, version and provenance (11)

- [Minor/major version policy and RelatedIdentifier relationships](https://support.datacite.org/docs/versioning)
- [Activities API records DOI metadata changes, time and responsible repository/member](https://support.datacite.org/docs/tracking-provenance)
- [Public REST API query model and metadataVersion/state fields](https://support.datacite.org/docs/how-do-i-query-the-rest-api-and-whats-in-the-response)
- [Single DOI response fields: metadataVersion, schemaVersion, state and relationships](https://support.datacite.org/docs/api-get-doi)
- [Findable, Registered and Draft DOI state semantics](https://support.datacite.org/docs/doi-states)
- [How Findable-to-Registered changes can indicate withdrawal/retraction](https://support.datacite.org/docs/how-do-i-detect-removed-records-or-retractions-with-the-rest-api)
- [Activities API query reference](https://support.datacite.org/reference/get_activities)
- [Single activity record API reference](https://support.datacite.org/reference/get_activities-id)
- [Metadata retrieval routes including public API, OAI-PMH and monthly data files](https://support.datacite.org/docs/retrieve-metadata-with-an-api)
- [Public DOI metadata snapshot and coverage notes](https://support.datacite.org/docs/datacite-public-data-file)
- [Repository/provider filters and cursor pagination](https://support.datacite.org/docs/how-can-i-use-the-datacite-api-to-search-and-retrieve-the-dois-and-metadata-for-my-organization-or-a-specific-repository)

### Author and organization identity (7)

- [ORCID source versus assertion origin: identity provenance, not authorship proof](https://support.orcid.org/hc/en-us/articles/360022948733-Where-can-I-see-the-source-of-information-on-my-record)
- [DOI/PMID import pre-fills data but the user must inspect and correct it](https://support.orcid.org/hc/en-us/articles/360022298153-Add-works-using-an-identifier)
- [ORCID works may be imported by trusted systems or entered manually](https://support.orcid.org/hc/en-us/articles/360006973133-Add-works-to-your-ORCID-record)
- [ROR affiliation matching: use chosen:true; no automatic top-score selection](https://ror.readme.io/docs/api-affiliation)
- [ROR organization matching options and inactive/successor records](https://ror.readme.io/docs/matching)
- [ROR API v2, rate limits and retrieval scope](https://ror.readme.io/docs/rest-api)
- [May 2026 single-search default and matching performance details](https://ror.readme.io/changelog/2026-05-26-default-affiliation-matching-strategy-is-now-single-search)

### Library authority and publication identifiers (14)

- [MARC 21 authority format, Update 43 (November 2026)](https://www.loc.gov/marc/authority/)
- [MARC 21 bibliographic format and edition/imprint/identifier fields](https://wwws.loc.gov/marc/bibliographic/)
- [Library of Congress id.loc.gov authority and bibliographic Linked Data API](https://www.loc.gov/apis/additional-apis/linked-data-service/)
- [MARC documentation update status](https://www.loc.gov/marc/status.html)
- [MARC 21 authority Appendix H data provenance subfields](https://www.loc.gov/marc/authority/adapndxh.html)
- [MARC 21 bibliographic Appendix J data provenance subfields](https://loc.gov/marc/bibliographic/bdapndxj.html)
- [ISBN 7th edition user manual; edition/product identity and limitations](https://www.isbn-international.org/content/isbn-users-manual/29)
- [ISSN network role in identifying serial publications](https://www.issn.org/the-centre-and-the-network/our-organization/le-reseau-issn-en/)
- [ISSN Portal access and subscription/API boundaries](https://www.issn.org/services/subscribe-to-the-register/subscription-options/)
- [ISSN Linked Data description model](https://www.issn.org/understanding-the-issn/assignment-rules/issn-linked-data-application-profile/)
- [Current WorldCat Search API v2 reference](https://developer.api.oclc.org/wcv2)
- [OCLC API catalogue](https://developer.api.oclc.org/)
- [OCLC WSKey, OAuth, account and institutional eligibility requirements](https://www.oclc.org/developer/support/faq.en.html)
- [WorldCat Search API v1 ended in December 2024; transition to v2](https://www.oclc.org/developer/support/worldcat-search-transition.en.html)

### Publication status, provenance and interchange (11)

- [NISO RP-45-2024 CREC: structured status metadata for retractions, removals and expressions of concern](https://www.niso.org/publications/rp-45-2024-crec)
- [CREC implementation context and standing committee](https://www.niso.org/standards-committees/crec)
- [COPE Version 3 (March 2025) duplicate-publication investigation flowchart](https://publicationethics.org/sites/default/files/2025-04/duplicate-publication-published-article-cope-flowchart.pdf)
- [ICMJE medical-journal guidance on misconduct, expressions of concern and retractions](https://icmje.org/recommendations/browse/publishing-and-editorial-issues/scientific-misconduct-expressions-of-concern-and-retraction.html)
- [W3C provenance model: entities, activities, agents, derivation and responsibility](https://www.w3.org/TR/prov-dm/)
- [NISO JATS 1.4 publishing tag library](https://jats.nlm.nih.gov/publishing/1.4/)
- [Structured bibliographic citation element](https://jats.nlm.nih.gov/publishing/tag-library/1.4/element/element-citation.html)
- [Mixed citation and best-practice metadata for matching](https://jats.nlm.nih.gov/publishing/tag-library/1.4/element/mixed-citation.html)
- [Reference-list and bibliographic-item structure](https://jats.nlm.nih.gov/publishing/tag-library/1.4/element/ref-list.html)
- [Correction, retraction, preprint and version-of-record relations](https://jats.nlm.nih.gov/publishing/tag-library/1.4/attribute/related-article-type.html)
- [Identifier type and assigning-authority distinction](https://jats.nlm.nih.gov/publishing/tag-library/1.4/attribute/pub-id-type.html)

## Verification boundary

The pilot inspected the public Nagornaya source list and Part IV, the exact source registry/schema and regression tests at main `c2170148a506bf8ddfc0e01fcddede7ca6e59c3c`, and the three publisher-hosted TMSJ PDFs listed above. External service documentation was reviewed; no external API credentials, bulk API calls, full-text downloads beyond the three public pilot PDFs, or service integration were used. The cause of the three PDF pagination discrepancies remains unresolved. No production modification was made. This is an editorial/technical audit, not a theological verdict or legal opinion.
