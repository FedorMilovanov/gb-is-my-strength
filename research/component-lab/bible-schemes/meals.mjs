// RUSSYN. The ranges define this comparison, including the setting and response.
// A display value never replaces the words on which it is based.
import assert from 'node:assert/strict';

export function mealSources(books,readings){
 const list=[];
 function add(key,episode,code,ch,first,last,details){
   const id=books.findIndex(b=>b.code===code),book=books[id];
   const place=book.short+' '+ch+':'+first+'–'+last;
   const topics=episode===2?['five','four']:['start','bread','fish','share','crowd','rest'];
   const facts={};
   assert.equal(topics.length,details.length);
   for(const [i,[v,phrase]] of details.entries()){
     assert(v>=first&&v<=last&&readings[code][ch-1][v-1].includes(phrase),place+' · '+v+' '+phrase);
     facts[topics[i]]={v,phrase};
   }
   list.push({key,episode,code,ch,first,last,ref:[id+1,ch,place],facts});
 }
 add('mt14',0,'MAT',14,13,21,[
   [14,'сжалился над ними'],[17,'пять хлебов'],[17,'две рыбы'],[19,'дал хлебы ученикам, а ученики народу'],
   [21,'около пяти тысяч человек, кроме женщин и детей'],[20,'двенадцать коробов полных']
 ]);
 add('mk6',0,'MRK',6,30,44,[
   [34,'как овцы, не имеющие пастыря'],[38,'пять хлебов'],[38,'две рыбы'],[41,'дал ученикам Своим, чтобы они раздали им'],
   [44,'около пяти тысяч мужей'],[43,'двенадцать полных коробов']
 ]);
 add('lk9',0,'LUK',9,10,17,[
   [11,'беседовал с ними о Царствии Божием'],[13,'пяти хлебов'],[13,'двух рыб'],[16,'дал ученикам, чтобы раздать народу'],
   [14,'около пяти тысяч человек'],[17,'двенадцать коробов']
 ]);
 add('jn6',0,'JHN',6,1,15,[
   [5,'где нам купить хлебов'],[9,'пять хлебов ячменных'],[9,'две рыбки'],[11,'раздал ученикам, а ученики возлежавшим'],
   [10,'людей числом около пяти тысяч'],[13,'двенадцать коробов']
 ]);
 add('mt15',1,'MAT',15,32,39,[
   [32,'уже три дня находятся при Мне'],[36,'семь хлебов'],[34,'немного рыбок'],[36,'дал ученикам Своим, а ученики народу'],
   [38,'четыре тысячи человек, кроме женщин и детей'],[37,'семь корзин полных']
 ]);
 add('mk8',1,'MRK',8,1,9,[
   [2,'уже три дня находятся при Мне'],[6,'семь хлебов'],[7,'немного рыбок'],[6,'дал ученикам Своим, чтобы они раздали'],
   [9,'около четырех тысяч'],[8,'семь корзин']
 ]);
 add('mt16',2,'MAT',16,5,12,[[9,'сколько коробов'],[10,'сколько корзин']]);
 add('boat',2,'MRK',8,14,21,[[19,'двенадцать'],[20,'семь']]);
 return list;
}

// Shared original motifs for the cover, comparison and paper. Vessels are
// counted with the same symbol. The passages do not specify their capacity.
export function mealIcon(kind){
 const stroke=(d,w=1.5)=>'<path d="'+d+'" stroke-width="'+w+'"/>';
 const fill=d=>'<path d="'+d+'" fill="currentColor" fill-opacity=".09" stroke-width="1.6"/>';
 const dot=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="currentColor" stroke="none"/>';
 let art;
 if(kind==='bread'){
   art=fill('M-25 3C-26-8-14-15-1-15S24-9 25 1C26 11 15 16 1 16S-24 13-25 3Z')+
     stroke('M-24 5C-11 13 13 14 24 4M-16-9Q-14-2-8 1Q-10-4-10-12M-4-14Q-3-7 4 0Q1-8 2-14M8-13Q10-6 15-3Q12-7 14-11',1.45)+
     stroke('M-20 1l4 4m1-1 3 3m4-1 3 3m2-2 2 2m4-1 2 1m5-4 3 1m2-3 3 1',.95)+dot(-18,-4,1)+dot(-6,-3,.75)+dot(8,3,1)+dot(18,-2,.8);
 }else if(kind==='fish'){
   art=fill('M-36 0Q-16-18 10-7L22-2Q26-7 35-8L32 0 35 9Q27 8 22 3Q-15 20-36 0Z')+
     stroke('M-19-8Q-12 0-19 8M-5-10Q-3-16 5-15L10-7M-6 9Q-3 14 4 14L9 8M-34 1Q-29 3-27 2M23 0L32-5M23 1L32 5')+
     stroke('M-12-5q6 4 0 7m7-8q6 4 0 8m6-7q6 3 0 7m6-4q5 2 0 5m-17 0 4 3m5-2 3 2',1.2)+dot(-25,-1,1.8);
 }else{
   art=fill('M-19-6H19L14 14Q2 17-14 14Z')+stroke('M-19-6q19 4 38 0M-13-6C-11-23 11-23 13-6M-10-6C-8-18 8-18 10-6M-17 0q17 4 34 0M-16 5q16 4 32 0M-15 10q15 4 30 0',1.65)+
     stroke('M-11-4l4 19M-4-4l2 19M4-4 2 15M11-4 7 15',1.25);
 }
 return '<g stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round">'+art+'</g>';
}
