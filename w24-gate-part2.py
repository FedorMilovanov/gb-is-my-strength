from pathlib import Path
root=Path(r'E:\GB_TEEN_SYSTEM_W24')
p=root/'scripts/teen-series-release-contract.mjs'
s=p.read_text(encoding='utf-8')
def once(old,new):
 global s
 assert s.count(old)==1,(old,s.count(old))
 s=s.replace(old,new)
def section(start,end,body):
 global s
 assert s.count(start)==1,(start,s.count(start))
 assert s.count(end)==1,(end,s.count(end))
 i=s.index(start);j=s.index(end,i)
 s=s[:i]+body+s[j:]
tick=chr(96); dollar=chr(36)
needle='  const sourceRel = '+tick+'src/content/articles/'+dollar+'{slug}.mdx'+tick+';'
once(needle, needle+"""
  const group = GROUPS.find((g) => g.rows.some((row) => row[1] === pageId));
  if (!group) { fail(slug + ': unexpected source series ownership'); continue; }""")
once("""    'series: "teen-double-life"',""","""    'series: "' + group.key + '"',""")
# preserve source/anchors; only change progress and mark semantics
start='  if (!config.includes('+tick+'readingProgressDoneMin: '+dollar+'{done}'+tick+'))'
end='\n}\n\nif (exists('+"'data/route-search-policy.json'"+'))'
body="""  if (!config.includes('readingProgressDoneMin: ' + done))
    fail(slug + ': series progress offset drift');
  if (!config.includes('readingProgressPartMin: ' + minutes))
    fail(slug + ': reading-time witness drift');
  if (!config.includes("mark: { kind: '" + group.kind + "', value: '" + mark + "' }"))
    fail(slug + ': typed mark drift');
"""
section(start,end,body)
start='      const stepText = '+tick+'Шаг '+dollar+'{rowIndex + 1} из '+dollar+'{ITEMS.length}'+tick+';'
end='    }\n    if (route === LANDING) {'
body="""      const adult = rowIndex >= 3;
      const groupName = adult ? ADULT_KEY : SERIES_KEY;
      if (/Шаг\\s+[0-9]+\\s+из\\s+7/u.test(html))
        fail(route + ': forced seven-stage reader still published');
      if (!html.includes('data-gbs2-series="' + groupName + '"'))
        fail(route + ': rendered article series identity drifted');
      const total = adult ? row[3] : 114;
      if (!html.includes('data-gbs2-done-min="' + row[4] + '"') ||
          !html.includes('data-gbs2-total-min="' + total + '"'))
        fail(route + ': independent-cycle progress mismatch');
"""
section(start,end,body)
once("      if (!html.includes('data-gbs2-series=\"teen-double-life\"')) fail("+tick+dollar+"{route}: reader series identity missing"+tick+");",
"""      const groupName = rowIndex >= 3 ? ADULT_KEY : SERIES_KEY;
      if (!html.includes('data-gbs2-series="' + groupName + '"'))
        fail(route + ': rendered series identity missing');""")
old="      if (!html.includes(SERIES_RAIL)) fail("+tick+dollar+"{route}: responsive series-cover derivative missing"+tick+");"
once(old,"""      if (!html.includes(SERIES_RAIL)) fail(route + ': responsive hero derivative missing');
      if (!html.includes('id="adult-studies"') || !html.includes('adult-studies-title'))
        fail(route + ': independent adult study group missing');
      if (/Шаг\\s+[0-9]+\\s+из\\s+7/u.test(html))
        fail(route + ': forced seven-step landing remains');""")
once("console.log("+tick+"  routes: "+dollar+"{requiredOwnership.length} (landing + 7 articles)"+tick+");",
     "console.log('  routes: ' + requiredOwnership.length + ' (shared landing, 3 teen + 4 adult articles)');")
once("console.log('  order: I -> II -> III -> IV -> V -> VI -> VII');",
     "console.log('  groups: teen trilogy 114m and four independent adult topics');")
p.write_text(s,encoding='utf-8')
print('RELEASE_GATE_PART2_UPDATED')
