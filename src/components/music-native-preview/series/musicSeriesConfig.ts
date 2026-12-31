import { defineSeriesConfig } from '@/components/article-pilots/_shared/series/seriesConfig';

export const hub = '/music-worship-arena/music/';
export const title = 'Иустин Мученик: богослужение и гимны II века';
export const cover = hub + 'img/cover-iustin.jpg';
// Editorial estimate: 959 words incl. bibliography and imprint, excluding demo note; 180 wpm, rounded up.
export const readingMinutes = 6;
export const pageId = 'iustin';
export const localRoute = '/music-native-preview/iustin/';
export const veniId = 'veni-emmanuel';
export const veniTitle = 'Приди, приди, Эммануил';
export const veniCover = hub + 'img/scores.jpg';
// 1240 words, including sources and imprint. The preview notice is excluded.
export const veniMinutes = 7;
export const veniRoute = '/music-native-preview/veni-emmanuel/';
const totalMinutes = readingMinutes + veniMinutes;

export const MUSIC = defineSeriesConfig({
  seriesId: 'music-preview',
  seriesTitle: 'Музыка и богослужение',
  seriesTitleFull: 'Музыка и богослужение',
  railBackHref: hub + 'index.html',
  theme: 'cantus',
  quiz: [],
  breadcrumbParent: {label:'Музыка и богослужение',href:hub+'index.html'},
  items: [
    {id:'psalms',mark:{kind:'label',value:'Псалмы'},title:'Псалмы · PSALMVS',shortTitle:'Псалтирь',href:hub+'psalms/index.html',readingTime:'Раздел'},
    {id:'ot',mark:{kind:'label',value:'Ветхий Завет'},title:'Музыка Ветхого Завета',shortTitle:'Ветхий Завет',href:hub+'ot/index.html',readingTime:'Раздел'},
    {id:pageId,mark:{kind:'roman',value:'I'},title,shortTitle:'Иустин Мученик',href:localRoute,readingTime:`${readingMinutes} мин`},
    {id:veniId,mark:{kind:'roman',value:'II'},title:veniTitle,shortTitle:'Приди, приди, Эммануил',href:veniRoute,readingTime:`${veniMinutes} мин`},
    {id:'sources',mark:{kind:'label',value:'Источники'},title:'Каталог источников',shortTitle:'Источники',href:hub+'psalms/index.html#istochniki',readingTime:'Справочник'},
  ],
  pages: {
    [pageId]: {
      id:pageId,label:title,title,mobileSection:'Ранняя Церковь',
      partLabel:'Содержание статьи',readingProgressDoneMin:0,readingProgressPartMin:readingMinutes,readingProgressTotalMin:totalMinutes,
      railNowTitle:'Иустин Мученик',railCover:cover,partDialogLabel:title,
      partToc:[
        {href:'#philosoph',label:'Философ из Флавии Неаполиса',level:2,current:true},
        {href:'#apology',label:'Зачем философ писал императору',level:2},
        {href:'#sunday',label:'Воскресное собрание, II век',level:2},
        {href:'#singing',label:'Пение, гимны и псалмы',level:2},
        {href:'#twice',label:'Кто поёт — дважды молится',level:2},
        {href:'#augustin',label:'Атрибуция Августину не подтверждена',level:3},
        {href:'#today',label:'Что мы слышим сегодня',level:2},
        {href:'#sources',label:'Первоисточники и литература',level:2},
      ]
    },
    [veniId]: {
      id:veniId,label:veniTitle,title:veniTitle,mobileSection:'История гимна',
      partLabel:'Содержание статьи',readingProgressDoneMin:readingMinutes,readingProgressPartMin:veniMinutes,readingProgressTotalMin:totalMinutes,
      railNowTitle:veniTitle,railCover:veniCover,partDialogLabel:veniTitle,
      partToc:[
        {href:'#name',label:'Кого зовут по имени',level:2,current:true},
        {href:'#antiphons',label:'Почему последнее имя оказалось первым',level:2},
        {href:'#israel',label:'О ком просят и кого утешают',level:2},
        {href:'#editions',label:'Что изменил один глагол',level:2},
        {href:'#processional',label:'Почему след напева ведёт к погребению',level:2},
        {href:'#russian',label:'Что сохранилось в переводе',level:2},
        {href:'#expectation',label:'Почему мы всё ещё просим Христа прийти',level:2},
        {href:'#sources',label:'Источники и сверка',level:2},
      ]
    }
  }
});
