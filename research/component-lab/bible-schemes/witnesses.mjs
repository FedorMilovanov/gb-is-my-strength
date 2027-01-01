// The first reference is the displayed verse. The following references are
// the passages to open, in reading order. References are kept separate from
// editorial prose and never inferred from a name or from a shared chapter.
import assert from 'node:assert/strict';
const mothers=[
 'GEN 35:23|GEN 35:23|GEN 30:21',
 'GEN 35:24|GEN 35:16-20|GEN 35:24',
 'GEN 30:5|GEN 30:3-8|GEN 35:25',
 'GEN 30:10|GEN 30:9-13|GEN 35:26'
];
const places={
 names:['GEN 4:17|GEN 4:17-18','GEN 5:24|GEN 5:18-24'],
 lifetimes:['GEN 5:5|GEN 5:3-25','GEN 5:24|GEN 5:21-24','GEN 7:6|GEN 7:6|GEN 5:25-32'],
 noah:['GEN 10:2|GEN 10:2-5','GEN 10:6|GEN 10:6-18','GEN 10:22|GEN 10:21-24'],
 nations:['GEN 10:4|GEN 10:1-5','GEN 10:14|GEN 10:6-20','GEN 10:24|GEN 10:21-32'],
 twins:['GEN 10:7|GEN 10:6-7','GEN 10:29|GEN 10:25-29'],
 terah:['GEN 11:24|GEN 11:22-26','GEN 11:29|GEN 11:26-29|GEN 22:20-23','GEN 11:27|GEN 11:27-31'],
 abraham:['GEN 16:16|GEN 16:15-16','GEN 21:5|GEN 21:1-5|GEN 25:9','GEN 25:2|GEN 25:1-4'],
 rebecca:['GEN 24:67|GEN 24:67|GEN 25:20-26','GEN 29:16|GEN 24:29|GEN 29:10-12|GEN 29:16-18'],
 overlap:['GEN 21:5|GEN 21:5|GEN 25:7','GEN 25:26|GEN 21:5|GEN 25:26|GEN 25:7','GEN 17:17|GEN 17:17|GEN 23:1'],
 jacob:mothers,
 births:['GEN 30:21|GEN 29:32-35|GEN 30:17-21|GEN 35:23','GEN 35:18|GEN 30:22-24|GEN 35:16-20',mothers[2],mothers[3]],
 blessing:['GEN 48:14|GEN 48:13-19','GEN 48:20|GEN 41:50-52|GEN 48:13-20'],
 moses:['EXO 6:18|EXO 6:16-20','NUM 26:59|NUM 26:57-60|EXO 6:20'],
 bethlehem:['RUT 4:20|RUT 4:18-21','RUT 4:22|RUT 4:13-17|RUT 4:21-22'],
 ruth:['RUT 4:13|RUT 4:13-17','RUT 4:16|RUT 4:13-17'],
 david:['MAT 1:6|MAT 1:5-7|1CH 3:5','LUK 3:31|LUK 3:31-32|1CH 3:5'],
 josephs:['LUK 3:23|LUK 3:23|MAT 1:16|MAT 1:18-25','LUK 3:24|LUK 3:24-25','LUK 3:26|LUK 3:26','LUK 3:30|LUK 3:29-30'],
 cainan:['LUK 3:36|LUK 3:35-36','LUK 3:37|LUK 3:37-38'],
 exile:['MAT 1:12|MAT 1:11-13','LUK 3:27|LUK 3:27'],
 gospels:['MAT 1:16|MAT 1:1-17','LUK 3:23|LUK 3:23-38'],
 camp:[9,16,24,31].map((n,i)=>'NUM 2:'+n+'|NUM 2:'+[3,10,18,25][i]+'-'+n),
 silver:['EXO 38:26|EXO 38:25-26|NUM 2:32-33','EXO 38:27|EXO 38:27','EXO 38:28|EXO 38:25-28'],
 jeremiah:['JER 1:2|JER 1:1-3','2KI 25:9|2KI 25:8-12|JER 1:3'],
 jonah:['JON 1:3|JON 1:1-3|JON 1:14-16','JON 2:10|JON 2:1-11','JON 3:10|JON 3:1-5|JON 3:10','JON 4:11|JON 4:1-3|JON 4:10-11'],
 psalms:['PSA 116:2|PSA 116:1-2','PSA 118:176|PSA 118:1-8|PSA 118:169-176'],
 harmony:[],
 echoes:[],
 loaves:['MRK 8:19|MRK 6:38-44|MRK 8:19','MRK 8:20|MRK 8:1-9|MRK 8:20']
};
const notes={
 lifetimes:['Расчёт по возрастам в Быт 5. От 930 лет жизни Адама вычитаем 874 года до рождения Ламеха.',null,'Год отсчитывается от сотворения Адама. Слагаемые взяты из возрастов в Быт 5 и 7.'],
 overlap:['175 − 100 = 75 лет.','175 − (100 + 60) = 15 лет.','127 − 90 = 37 лет.'],
 nations:[
   'Елиса упомянут в Быт 10:2 и 10:4. В традиционном счёте таблицы он учтён один раз, в ветви Иавана.',
   'Филистимляне упомянуты в пояснении в Быт 10:14. В традиционной таблице они не выделены отдельной строкой.',
   'В этом издании Каинан назван в Быт 10:22 и 10:24. В традиционный счёт таблицы он не входит.'
 ],
 silver:[null,null,'1 775 ÷ 301 775 × 100 ≈ 0,59 %.'],
 jeremiah:Array(2).fill('Год до Р. Х. дан по хронологии атласа ГБ. В тексте указано время царствования.'),
 psalms:[null,'22 × 8 = 176 стихов. В Синодальном переводе акростих оригинала не воспроизводится.']
};
export function witnesses(sheets,books,readings){
 const refs={};
 const parse=token=>{
   const [,code,chapter,a,b]=token.match(/^([1-3A-Z]{3}) (\d+):(\d+)(?:-(\d+))?$/)||[];
   const i=books.findIndex(book=>book.code===code),ch=Number(chapter),last=Number(b||a);
   assert(i>=0&&+a>0&&+a<=last&&readings[code][ch-1]?.[last-1],token);
   return [i+1,ch,books[i].short+' '+ch+':'+a+(b?'–'+b:'')];
 };
 for(const {slug,spots} of sheets){
   if(slug==='churches')continue;
   assert.equal(places[slug]?.length,spots.length,slug);
   refs[slug]=places[slug].map((row,i)=>{
     const [verse,...links]=row.split('|').map(parse);
     const v=Number(verse[2].split(':')[1]);
     assert(links.some(([id,ch,label])=>{
       const range=label.split(':')[1].split('–').map(Number);
       return id===verse[0]&&ch===verse[1]&&v>=range[0]&&v<=range.at(-1);
     }),row);
     return {verse,links,note:notes[slug]?.[i]||''};
   });
 }
 return refs;
}
