import assert from 'node:assert/strict';

// Psalm 119 in Hebrew corresponds to Psalm 118 in this edition of RUSSYN.
// Initials were checked for all 176 verses against the Hebrew text at
// https://mechon-mamre.org/p/pt/pt26b9.htm. One opening word per stanza is
// included as an example. No English translation or remote asset is needed.
export function psalmData(readings){
 const [short,,long]=readings.PSA.slice(115,118);
 const alphabet=[...'אבגדהוזחטיכלמנסעפצקרשת'];
 const names='Алеф Бет Гимел Далет Хе Вав Заин Хет Тет Йод Каф Ламед Мем Нун Самех Аин Пе Цади Коф Реш Шин Тав'.split(' ');
 const examples='אַשְׁרֵי בַּמֶּה גְּמֹל דָּבְקָה הוֹרֵנִי וִיבֹאֻנִי זְכֹר חֶלְקִי טוֹב יָדֶיךָ כָּלְתָה לְעוֹלָם מָה נֵר סֵעֲפִים עָשִׂיתִי פְּלָאוֹת צַדִּיק קָרָאתִי רְאֵה שָׂרִים תִּקְרַב'.split(' ');
 assert.equal(short.length,2);
 assert.equal(long.length,176);
 assert.equal(long.length,8*alphabet.length);
 assert.equal(names.length,alphabet.length);
 assert.deepEqual(examples.map(w=>w[0]),alphabet);
 const groups=alphabet.map((letter,i)=>({letter,name:names[i],example:examples[i],first:i*8+1}));
 // Explicit lists keep e.g. «заповедал» distinct from the noun «заповедь».
 const terms=[
   ['word','Слово','слово слова слову слове слов'],
   ['law','Закон','закон законе закона законом закону'],
   ['path','Путь','путь пути путями путем путях'],
   ['heart','Сердце','сердце сердца сердцем'],
   ['command','Заповедь','заповедь заповеди заповедей заповедях заповедями заповедям заповедью']
 ].map(([key,title,forms])=>{
   const words=forms.split(' '),hits=[];
   for(const [i,text] of long.entries()){
     const tokens=text.toLowerCase().replaceAll('ё','е').match(/[а-я]+/g)||[];
     const matches=tokens.filter(w=>words.includes(w));
     if(matches.length)hits.push({v:i+1,form:matches[0],count:matches.length});
     assert(new Set(matches).size<2,'Multiple distinct matching forms in Psalm 118:'+ (i+1));
   }
   assert.deepEqual([...new Set(hits.map(h=>h.form))].sort(),words.slice().sort(),key);
   return {key,title,words,hits};
 });
 return {groups,terms};
}
