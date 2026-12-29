from pathlib import Path
p=Path(r'E:\GB_TEEN_SYSTEM_W24\scripts\teen-series-release-contract.mjs')
s=p.read_text('utf-8')
def rep(a,b):
 global s
 n=s.count(a)
 if n!=1:raise ValueError('pattern count '+str(n)+' '+a[:80])
 s=s.replace(a,b)
rep("const SERIES_KEY = 'teen-double-life';","const SERIES_KEY = 'teen-double-life';\nconst ADULT_KEY = 'adult-children-family';")
for a,b in [
("['IV', 'adult-child-authority'","['ОСНОВА', 'adult-child-authority'"),
("['V', 'adult-child-home-money'","['ДОМ', 'adult-child-home-money'"),
("['VI', 'adult-child-left-home'","['УХОД', 'adult-child-left-home'"),
("['VII', 'adult-daughter-marriage'","['БРАК', 'adult-daughter-marriage'"),
("35, 114, '06-adult-authority.webp'","35, 0, '06-adult-authority.webp'"),
("36, 149, '05-home-money.webp'","36, 0, '05-home-money.webp'"),
("37, 185, '04-left-home.webp'","37, 0, '04-left-home.webp'"),
("42, 222, '07-daughter-marriage.webp'","42, 0, '07-daughter-marriage.webp'")
]:rep(a,b)
rep("const railFor = (heroFile)","const TEEN_ITEMS=ITEMS.slice(0,3);\nconst ADULT_ITEMS=ITEMS.slice(3);\nconst groupFor=(pageId)=>ADULT_ITEMS.some((row)=>row[1]===pageId)?ADULT_KEY:SERIES_KEY;\nconst railFor = (heroFile)")
a=s.index("// GBS-TEEN-SERIES-CORE-STEP-PROGRESS")
b=s.index("if (!config.includes(\"railBackHref: '/podrostok-za-kadrom/'\"))",a)
s=s[:a]+"""// Preserve typed Reader; forbid the formerly mandatory seven-step sequence.
if (config.includes('coreSequence: { stepLabel: ')) fail('legacy forced seven-step sequence leaked');
if (!config.includes("seriesId: 'adult-children-family'")) fail('adult series typed config missing');
if (!read('src/components/article-pilots/gill-series/GillSeriesRail.astro').includes('coreStepMeta(config, parentId)'))
  fail('shared Reader core sequence support missing');
if (!wrapper.includes('coreStepMeta(series, pageId)') || !wrapper.includes('config={series}'))
  fail('Reader wrapper must select the independent study');
"""+s[b:]
rep("if (!wrapper.includes('data-gbs2-series=\"teen-double-life\"')) fail('teen wrapper series identity missing');","if (!wrapper.includes('data-gbs2-series={series.seriesId}')) fail('Reader study identity must be dynamic');")
a=s.index('const configItemStart = ')
b=s.index('for (const [mark, pageId, slug, minutes, done] of ITEMS)',a)
s=s[:a]+"""const configItemSource = config;
const expectedSlugs=ITEMS.map((row)=>row[2]);
const configSlugs=(name)=>{
 const at=config.indexOf('export const '+name);
 const st=config.indexOf('  items: [',at);
 const en=config.indexOf('  pages: {',st);
 if (at<0||st<0||en<0) {fail(name+': typed config boundaries missing');return [];}
 return [...config.slice(st,en).matchAll(/href: *'\\/articles\\/([^/]+)\\/'/g)].map((x)=>x[1]);
};
const teenSlugs=expectedSlugs.slice(0,3);
const adultSlugs=expectedSlugs.slice(3);
if (JSON.stringify(configSlugs('TEEN_DOUBLE_LIFE_SERIES'))!==JSON.stringify(teenSlugs)) fail('teen route order drift');
if (JSON.stringify(configSlugs('ADULT_CHILDREN_SERIES'))!==JSON.stringify(adultSlugs)) fail('adult route order drift');
"""+s[b:]
# A registry guard for two sets replaces only the old single-registry block.
a=s.index('const siteOrderBody = ')
b=s.index('const requiredOwnership = [',a)
s=s[:a]+"""const siteSlugs=(key)=>{
 const pos=siteData.indexOf("'"+key+"': [");
 if(pos<0)return [];
 return (siteData.slice(pos,siteData.indexOf(']',pos)).match(/'[^']+'/g)||[]).slice(1).map((x)=>x.slice(1,-1));
};
if(JSON.stringify(siteSlugs(SERIES_KEY))!==JSON.stringify(teenSlugs)) fail('teen SERIES_ORDER mismatch');
if(JSON.stringify(siteSlugs(ADULT_KEY))!==JSON.stringify(adultSlugs)) fail('adult SERIES_ORDER mismatch');
const adultRegistered=series[ADULT_KEY];
if(!registered||!adultRegistered||registered.baseUrl!=='/articles/'||adultRegistered.baseUrl!=='/articles/')
 fail('two study registry identities missing');
if(registered?.searchPolicy?.landingRoute!==LANDING) fail('teen landing search-policy drift');
if(registered?.parts?.length!==3 || adultRegistered?.parts?.length!==4) fail('3+4 registry membership mismatch');
ITEMS.forEach(([mark,pageId,slug,minutes],i)=>{
 const adult=i>=3;
 const part=adult?adultRegistered?.parts?.[i-3]:registered?.parts?.[i];
 if(!part||part.slug!==slug||part.readingTime!==minutes||part.status!=='published') fail(slug+': registry source mismatch');
 if(!adult&&String(part.n)!==mark) fail(slug+': teen Roman part mismatch');
 if(adult&&Number(part.n)!==i-2) fail(slug+': adult topic ordinal mismatch');
});
"""+s[b:]
p.write_text(s,'utf-8',newline='\n')
print('W25_RELEASE_CONTRACT_STAGE_A_OK')

