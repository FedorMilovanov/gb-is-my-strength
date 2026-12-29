from pathlib import Path
root=Path(r'E:\GB_TEEN_SYSTEM_W24')
p=root/'scripts/teen-series-runtime-browser-contract.mjs'
s=p.read_text(encoding='utf-8')
start=s.index('const teenNodes = compiled.nodes')
end=s.index('\nfor (const [edgeId, sourceRoute, targetRoute] of REQUIRED_LATERAL_EDGES)',start)
new="""const groups = [
  { id: 'teen-double-life', name: 'teen trilogy', routes: ROUTES.slice(0, 3) },
  { id: 'adult-children-family', name: 'independent adult studies', routes: ROUTES.slice(3) },
];
for (const group of groups) {
  const nodes = compiled.nodes
    .filter((node) => node.seriesId === group.id)
    .sort((a, b) => a.seriesIndex - b.seriesIndex);
  assert.equal(nodes.length, group.routes.length, \`\${group.name}: node count drifted\`);
  assert.deepEqual(nodes.map((node) => normalizeRoute(node.url)),
    group.routes.map(([route]) => route), \`\${group.name}: reader order drifted\`);
  assert.deepEqual(nodes.map((node) => node.seriesIndex),
    nodes.map((_, i) => i + 1), \`\${group.name}: seriesIndex must start at 1\`);
  const ids = new Set(nodes.map((node) => node.id));
  const edges = compiled.edges.filter((edge) =>
    edge.kind === 'series-next' && ids.has(edge.source) && ids.has(edge.target));
  assert.equal(edges.length, Math.max(0, nodes.length - 1),
    \`\${group.name}: series-next edge count drifted\`);
  for (let i = 0; i < nodes.length - 1; i += 1) {
    assert(edges.some((edge) => edge.source === nodes[i].id && edge.target === nodes[i + 1].id),
      \`\${group.name}: missing series-next \${i + 1} -> \${i + 2}\`);
  }
}
assert.equal(compiled.edges.filter((edge) => edge.kind === 'series-next' &&
  compiled.nodes.find((node) => node.id === edge.source)?.seriesId !==
  compiled.nodes.find((node) => node.id === edge.target)?.seriesId).length, 0,
  'series-next must never cross the teenage/adult boundary');
"""
new=new.replace(chr(92)+chr(96),chr(96)).replace(chr(92)+'$','$')
s=s[:start]+new+s[end:]
s=s.replace('  compiled relations: 7 teen nodes / 6 series-next edges / 3 verified lateral catalog edges','  compiled relations: 3 teen + 4 adult nodes, separate 2/3 series-next edges, 3 lateral edges')
p.write_text(s,encoding='utf-8')
# Browser audit maintains full 42 article/6 landing viewports while verifying split.
p=root/'scripts/teen-series-quality-browser-audit.mjs'
s=p.read_text(encoding='utf-8')
old="check(metrics.seriesIdentity === 'teen-double-life', route, viewport,"
assert s.count(old)==1
s=s.replace(old,"check(metrics.seriesIdentity === (spec.id.startsWith('adult-') ? 'adult-children-family' : 'teen-double-life'), route, viewport,")
old="cardCount: cards.length,"
assert s.count(old)==1
s=s.replace(old,"cardCount: cards.length,\n      teenCardCount: document.querySelectorAll('section[aria-labelledby=\"series-order\"] .teen-series-card').length,\n      adultCardCount: document.querySelectorAll('#adult-studies .teen-series-card').length,\n      forbiddenForcedSeven: /Шаг [0-9]+ из 7/.test(document.body.innerText),")
old="check(metrics.cardCount === 7 && metrics.uniqueLinks === 7, route, viewport,"
assert s.count(old)==1
s=s.replace(old,"check(metrics.teenCardCount === 3 && metrics.adultCardCount === 4 && !metrics.forbiddenForcedSeven, route, viewport,\n    'landing must show a 3-part teen trilogy and 4 separately labeled adult studies without a forced seven-step rail');\n  "+old)
p.write_text(s,encoding='utf-8')
print('OK runtime graph and quality gates adapted to 3+4 without dropping article scenes')