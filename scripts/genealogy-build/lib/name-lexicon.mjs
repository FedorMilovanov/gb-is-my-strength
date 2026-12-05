// Research-only lexical resolver: never conflate TIPNR identities and Strong roots.
function strongRoot(value) {
  const match = /^([HG])0*(\d+)[A-Z]*$/u.exec(String(value ?? ''));
  return match ? match[1] + String(Number(match[2])) : null;
}

export function indexNameLexicon(doc, persons) {
  const personKeys = new Set(persons.map(person => person.key));
  const nonPersonKeys = new Set(['Edom@Gen.25.30', 'Bozrah@Gen.36.33', 'Molech@Lev.18.21']);
  const exact = new Map(), nonPersons = new Map(), lexemes = new Map(), byStrong = new Map();
  for (const entry of doc.entries ?? []) {
    if (!entry.key || exact.has(entry.key) || nonPersons.has(entry.key)) throw new Error('Invalid or duplicate etymology key: ' + entry.key);
    if (personKeys.has(entry.key)) exact.set(entry.key, entry);
    else if (nonPersonKeys.has(entry.key)) nonPersons.set(entry.key, entry);
    else throw new Error('Unknown etymology key: ' + entry.key);
  }
  for (const entry of doc.lexemes ?? []) {
    if (!entry.id || lexemes.has(entry.id) || 'key' in entry || !entry.strongs?.length || !entry.sources?.length) throw new Error('Invalid lexical record: ' + entry.id);
    lexemes.set(entry.id, entry);
    for (const code of entry.strongs) {
      if (strongRoot(code) !== code || byStrong.has(code)) throw new Error('Invalid or ambiguous lexical Strong root: ' + code);
      byStrong.set(code, entry);
    }
  }
  function resolve(person) {
    if (!person || !personKeys.has(person.key)) return null;
    const direct = exact.get(person.key);
    if (direct) return { scope: 'person', entry: direct };
    // Only the primary name can supply a lexical fallback; aliases must not.
    const primary = person.names?.[0];
    if (!primary || primary.en !== person.en) return null;
    const lexeme = byStrong.get(strongRoot(primary.strong));
    return lexeme ? { scope: 'lexeme', entry: lexeme } : null;
  }
  return { exact, nonPersons, lexemes, resolve };
}
