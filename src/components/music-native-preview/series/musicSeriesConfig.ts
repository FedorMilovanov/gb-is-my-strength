import covers from './covers.json';
import { defineSeriesConfig } from '@/components/article-pilots/_shared/series/seriesConfig';

export const hub = '/music-worship-arena/music/';
export const title = 'Иустин Мученик: богослужение и гимны II века';
export const cover = hub + covers['iustin'].file;
// 3727 words through the last section before sources, 180 wpm rounded up.
export const readingMinutes = 21;
export const pageId = 'iustin';
export const localRoute = '/music-native-preview/iustin/';
export const veniId = 'veni-emmanuel';
export const veniTitle = 'Приди, приди, Эммануил';
export const veniCover = hub + covers['veni-emmanuel'].file;
// 3211 words through the last section before sources, 180 wpm rounded up.
export const veniMinutes = 18;
export const veniRoute = '/music-native-preview/veni-emmanuel/';
export const voiceId = 'golos-obshchiny';
export const voiceTitle = 'Когда поёт вся церковь';
export const voiceCover = hub + covers['golos-obshchiny'].file;
// 4449 words through the last section before sources, 180 wpm rounded up.
export const voiceMinutes = 25;
export const voiceRoute = '/music-native-preview/golos-obshchiny/';
const totalMinutes = readingMinutes + veniMinutes + voiceMinutes;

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
    {id:voiceId,mark:{kind:'roman',value:'III'},title:voiceTitle,shortTitle:voiceTitle,href:voiceRoute,readingTime:`${voiceMinutes} мин`},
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
        {href:'#bread',label:'Что делать с хлебом, который дал Бог',level:2},
        {href:'#brothers',label:'Кого Христос называет братьями',level:2},
        {href:'#voices',label:'Хор, светильники и два голоса дома',level:2},
        {href:'#table',label:'Можно ли взять в руки лиру',level:2},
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
        {href:'#antiphons',label:'Как последнее имя оказалось первым',level:2},
        {href:'#images',label:'Что стало с именами из пророчеств',level:2},
        {href:'#israel',label:'О ком просят и кого утешают',level:2},
        {href:'#editions',label:'Что изменил один глагол',level:2},
        {href:'#english',label:'Родится для тебя или придёт к тебе',level:2},
        {href:'#processional',label:'Почему след напева ведёт к погребению',level:2},
        {href:'#russian',label:'Что сохранилось в переводе',level:2},
        {href:'#expectation',label:'Почему мы всё ещё просим Христа прийти',level:2},
        {href:'#sources',label:'Источники и сверка',level:2},
      ]
    },
    [voiceId]: {
      id:voiceId,label:voiceTitle,title:voiceTitle,mobileSection:'Пение общины',
      partLabel:'Содержание статьи',readingProgressDoneMin:readingMinutes+veniMinutes,readingProgressPartMin:voiceMinutes,readingProgressTotalMin:totalMinutes,
      railNowTitle:voiceTitle,railCover:voiceCover,partDialogLabel:voiceTitle,
      partToc:[
        {href:'#novyi-zavet',label:'Три голоса у Луки',level:2,current:true},
        {href:'#kolossy',label:'Кто ещё слушает',level:2},
        {href:'#word',label:'От кого мы согласны принять наставление',level:2},
        {href:'#milan',label:'Почему в Милане пели по ночам',level:2},
        {href:'#tears',label:'Почему Августина тревожили собственные слёзы',level:2},
        {href:'#ostia',label:'Псалтирь в руках Еводия',level:2},
        {href:'#ustav',label:'Зачем замедляли пение',level:2},
        {href:'#psalm-118',label:'Один псалом на два дня',level:2},
        {href:'#reform',label:'Какое слово вычеркнет переводчик',level:2},
        {href:'#baptists',label:'Можно ли выйти перед последней песней',level:2},
        {href:'#gusli',label:'Зачем одну мелодию печатали дважды',level:2},
        {href:'#lament',label:'Когда последняя строка остаётся скорбной',level:2},
        {href:'#segodnya',label:'Что слышно в последнем ряду',level:2},
        {href:'#sources',label:'Источники и примечания',level:2},
      ]
    }
  }
});
