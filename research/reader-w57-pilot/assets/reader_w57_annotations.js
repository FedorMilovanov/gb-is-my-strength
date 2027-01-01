/* ARGON W57: personal in-article annotations inside the REAL Product Library.
   No article HTML rewriting, no second notes store, no public/user-data upload. */
(()=>{'use strict';
  const $=s=>document.querySelector(s);
  const qKey='gb-highlights-v1',nKey='gb-reader-notes-v1';
  const colors=['amber','sage','lime','rose','blue'];
  const colorNames={amber:'Янтарный',sage:'Оливковый',lime:'Мягкий лаймовый',rose:'Пыльно-розовый',blue:'Голубой'};
  const kinds=['marker','underline','quote'];
  const hex={amber:'#eacb93',sage:'#c6d5ae',lime:'#d9dc8b',rose:'#dab7ba',blue:'#bfd2da'};
  const normalize=s=>String(s||'').replace(/\s+/g,' ').trim();
  const pathname=()=>location.pathname.replace(/\/+$/,'')||'/';
  const samePage=r=>{try{return new URL(r.url||'',location.origin).pathname.replace(/\/+$/,'')===pathname()}catch(_){return false}};
  const read=key=>{try{let x=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(x)?x:[]}catch(_){return[]}};
  const hash=s=>{
    let h=2166136261;
    for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}
    return(h>>>0).toString(36);
  };
  // The canonical Product library now owns capture, projection and exact
  // anchors at both widths. Do not revive a second W57 resolver here.
  const capture=(...args)=>window.GBReaderAnchors?.capture(...args);
  const resolve=(...args)=>window.GBReaderAnchors?.resolve(...args);
  function start(){
    if(!document.body.classList.contains('np-w57-ready')||!window.GBHighlights)return false;
    if(window.__NP_W57_ANNOTATIONS__)return true;
    const article=window.GBReaderContract?.articleRoot?.(document);
    const rightScroll=$('#npUResearch .np-u-right-scroll');
    // Only the one selected source ARTICLE owns ranges; catalog MAINs do not.
    if(!article?.matches('article')||!article.closest('main.np-u-reader-main')||!rightScroll)
      return false;
    let currentColor='amber',lastUndo=null;
    const section=document.createElement('details');
    section.id='npW57NotesDetails';section.className='np-w57-accordion';
    section.innerHTML='<summary><span class="np-w57-summary-label"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3 19h12M6 15l1-4L17 1l4 4-10 10-5 1zM14 4l4 4"/></svg>Пометы <span class="np-w57-count" id="npW57NotesCount">0</span></span></summary>'+
      '<div class="np-w57-detail-body">'+
       '<p class="np-w57-tool-help">Цвет следующего выделения</p>'+
       '<div class="np-w57-palette" role="group" aria-label="Цвет выделения" id="npW57Palette"></div>'+
       '<div id="npW57NotesStatus" role="status" aria-live="polite" class="np-w57-tool-help"></div>'+
       '<div id="npW57Undo" class="np-w57-tool-help" role="status" hidden></div>'+
       '<div id="npW57NoteEditor" class="np-w57-comment" hidden><label for="npW57NoteText">Заметка к выбранной цитате</label>'+
       '<blockquote class="np-w57-origin"></blockquote>'+
       '<textarea id="npW57NoteText" maxlength="12000" placeholder="Ваша мысль, вопрос или наблюдение"></textarea>'+
       '<div class="np-w57-note-actions"><button type="button" id="npW57SaveNote" aria-label="Сохранить заметку">Сохранить</button>'+
       '<button type="button" id="npW57CancelNote">Отмена</button></div></div>'+
       '<div class="np-w57-find" hidden><input type="search" aria-label="Найти в пометах по цитате, заметке, разделу или цвету" placeholder="Цитата, заметка, раздел, цвет" autocomplete="off" maxlength="160" aria-controls="npW57NotesList">'+
       '<div class="np-w57-order" role="group" aria-label="Порядок помет">'+
       '<button type="button" aria-pressed="true" data-order="recent">Сначала новые</button>'+
       '<button type="button" aria-pressed="false" data-order="text">По тексту</button></div>'+
       '<output aria-live="polite"></output></div>'+
       '<ol id="npW57NotesList" class="np-w57-annotation-list"></ol></div>';
    rightScroll.insertBefore(section,rightScroll.firstElementChild);
    const palette=section.querySelector('#npW57Palette');
    const list=section.querySelector('#npW57NotesList');
    const count=section.querySelector('#npW57NotesCount');
    const status=section.querySelector('#npW57NotesStatus');
    const undoHost=section.querySelector('#npW57Undo');
    const editor=section.querySelector('#npW57NoteEditor');
    const noteText=section.querySelector('#npW57NoteText');
    const toolbar=document.createElement('div');
    toolbar.id='npW57SelectionToolbar';toolbar.hidden=true;
    toolbar.setAttribute('role','toolbar');
    toolbar.setAttribute('aria-label','Действия с выделенным текстом');
    toolbar.innerHTML='<button type="button" data-w57-action="marker">Маркер</button>'+
      '<button type="button" data-w57-action="underline">Подчеркнуть</button>'+
      '<button type="button" data-w57-action="quote">Цитата</button>'+
      '<button type="button" data-w57-action="note">Заметка</button>';
    const showInk=()=>toolbar.style.setProperty('--np-w57-ink',hex[currentColor]);
    showInk();
    document.body.append(toolbar);
    const scheduleFrayed=()=>window.GBReaderAnchors?.paintInk?.();
    window.GBReaderPreferences?.subscribe?.(scheduleFrayed);
    document.fonts?.ready?.then(scheduleFrayed).catch(()=>{});
    for(const color of colors){
      const b=document.createElement('button');b.type='button';
      b.dataset.color=color;b.style.setProperty('--swatch',hex[color]);
      b.setAttribute('aria-label',colorNames[color]);
      b.title=b.getAttribute('aria-label');b.setAttribute('aria-pressed',String(color===currentColor));
      b.textContent='✓';b.style.color=color===currentColor?'#3c2c26':'transparent';
      palette.append(b);
    }
    const entries=()=>read(qKey).filter(x=>x&&typeof x==='object'&&!Array.isArray(x)&&
      typeof x.text==='string'&&((typeof x.id==='string'&&x.id.length>0)||Number.isSafeInteger(x.id))&&samePage(x) &&
      (x?.annotation?.version===1 || !!x.color)).map(x=>
      x?.annotation?.version===1 ? x : {...x,
        annotation:{version:0,kind:x.kind||'marker',color:x.color||'amber',noteId:null}});
    const all=()=>read(qKey);
    let rangeById=new Map(),pendingNoteId=null,pendingNoteSnapshot=null;
    const noteSaves=new WeakSet();
    function paint(){
      rangeById=new Map();
      const groups={};
      for(const kind of ['marker','underline'])for(const color of colors)groups[kind+'-'+color]=[];
      let missing=0;
      for(const item of entries()){
        const a=item.annotation;
        const r=a.version===1 ? resolve(article,a.anchor)
          : window.GBHighlights.resolveRange(item,article);
        if(!r){missing++;continue}
        rangeById.set(item.id,r);
        // Native Product already paints legacy ranges; this renderer owns v1.
        if(a.version===1&&groups[a.kind+'-'+a.color])
          groups[a.kind+'-'+a.color].push(r);
      }
      if(typeof CSS!=='undefined'&&CSS.highlights&&typeof Highlight!=='undefined'){
        for(const [key,ranges] of Object.entries(groups)){
          const name='np-w57-'+key;
          if(ranges.length)CSS.highlights.set(name,new Highlight(...ranges));
          else CSS.highlights.delete(name);
        }
      }
      scheduleFrayed();
      return missing;
    }
    function say(text){status.textContent=text;status.hidden=!text}
    // Only view state: the saved quote/note remains intact in Product's library.
    const expandedAnnotationText=new Set();
    const find=section.querySelector('.np-w57-find');
    const query=find.querySelector('input');
    const results=find.querySelector('output');
    const order=find.querySelector('.np-w57-order');
    const searchable=new WeakMap();
    const fold=value=>normalize(value).toLocaleLowerCase('ru').replace(/ё/g,'е');
    let byText=false;
    // Search only this article's public excerpts and labels. Keep personal notes
    // in the Library. Never resolve a range or write a record on a keystroke.
    function showMatch(node,plain,term,at,compact){
      const start=compact?Math.max(0,at-28):0;
      const end=compact?Math.min(plain.length,Math.max(96,at+term.length+45)):plain.length;
      const mark=document.createElement('mark');
      mark.textContent=plain.slice(at,at+term.length);
      node.replaceChildren((start?'…':'')+plain.slice(start,at),mark,
        plain.slice(at+term.length,end)+(end<plain.length?'…':''));
    }
    function appendCompactText(host,className,value,limit,key){
      const full=String(value||''),plain=normalize(full),folded=fold(plain);
      const long=plain.length>limit||full.split(/\r?\n/u).length>4;
      const text=document.createElement('span');text.className=className;
      host.append(text);
      const short=plain.slice(0,limit);
      const boundary=short.lastIndexOf(' ');
      const preview=(boundary>limit*.65?short.slice(0,boundary):short)+'…';
      const toggle=document.createElement('button');toggle.type='button';
      toggle.className='np-w57-text-disclosure';
      const sync=term=>{
        const open=expandedAnnotationText.has(key),collapsed=long&&!open;
        const at=term?folded.indexOf(term):-1;
        if(at>=0)showMatch(text,plain,term,at,collapsed);
        else text.textContent=collapsed?preview:full;
        text.classList.toggle('np-w57-preview-collapsed',collapsed&&at<0);
        toggle.textContent=open?'Свернуть':'Читать полностью';
        toggle.setAttribute('aria-expanded',String(open));
      };
      if(long){
        toggle.addEventListener('click',()=>{
          if(expandedAnnotationText.has(key))expandedAnnotationText.delete(key);
          else expandedAnnotationText.add(key);
          sync(fold(query.value));
        });
        host.append(toggle);
      }
      return {folded,sync};
    }
    function filterCards(){
      const term=fold(query.value);
      let visible=0;
      for(const row of list.children){
        const info=searchable.get(row);
        if(!info)continue;
        row.hidden=!!term&&!info.fields.some(field=>field.includes(term));
        if(row.hidden)continue;
        visible++;info.sync(term);
        if(info.noteButton){
          const hit=!!term&&info.noteFolded.includes(term);
          info.noteButton.classList.toggle('is-match',hit);
          info.noteButton.textContent=hit?'В заметке':'Заметка';
        }
        if(info.context){
          const at=term?info.labelFolded.indexOf(term):-1;
          info.context.classList.toggle('is-match',at>=0);
          if(at>=0)showMatch(info.context,info.label,term,at,true);
          else info.context.textContent=info.label;
        }
      }
      results.textContent=term?(visible?visible+' из '+list.children.length:'Нет совпадений'):'';
    }
    query.addEventListener('input',filterCards);
    query.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&query.value){
        e.stopPropagation();e.preventDefault();query.value='';filterCards();
      }
    });
    function sortCards(){
      const rows=Array.from(list.children);
      rows.sort((a,b)=>{
        const x=searchable.get(a),y=searchable.get(b);
        if(!x||!y)return 0;
        if(byText){
          if(x.range&&y.range){
            const position=x.range.compareBoundaryPoints(Range.START_TO_START,y.range);
            if(position)return position;
          }else if(x.range||y.range)return x.range?-1:1;
        }
        return y.time-x.time;
      });
      list.replaceChildren(...rows);
    }
    order.addEventListener('click',e=>{
      const button=e.target.closest('[data-order]');
      if(!button||button.getAttribute('aria-pressed')==='true')return;
      byText=button.dataset.order==='text';
      for(const item of order.children)item.setAttribute('aria-pressed',String(item===button));
      sortCards();
    });
    // The existing outline supplies the labels. Compare its heading nodes to
    // the already resolved source range, independent of the current scroll.
    function sourceSection(range,headings){
      if(!range)return '';
      for(let i=headings.length-1;i>=0;i--){
        const {node,roman,displayNumber=roman,title}=headings[i];
        if(node&&article.contains(node)&&range.comparePoint(node,0)<=0)
          return displayNumber?displayNumber+'. '+title:title;
      }
      return '';
    }
    let rangeRepaintPending=false;
    function repaint(){
      const saved=entries();
      const validKeys=new Set(saved.map(r=>String(r.id)+':quote'));
      for(const key of expandedAnnotationText)if(!validKeys.has(key))expandedAnnotationText.delete(key);
      count.textContent=String(saved.length);
      find.hidden=!saved.length;order.hidden=saved.length<2;
      if(!saved.length){query.value='';results.textContent=''}
      if(saved.length&&!window.GBReaderAnchors){
        if(rangeRepaintPending)return;
        rangeRepaintPending=true;
        list.replaceChildren();
        const message=document.createElement('li');message.className='np-w57-tool-help';
        message.textContent='Загружаются привязки к тексту…';list.append(message);
        window.GBHighlights.ensureRanges().then(()=>{
          rangeRepaintPending=false;repaint();
        },()=>{
          rangeRepaintPending=false;
          message.textContent='Не удалось загрузить привязки. Откройте раздел помет повторно.';
        });
        return;
      }
      const missing=paint();list.replaceChildren();
      if(!saved.length){
        const msg=document.createElement('li');msg.className='np-w57-tool-help';
        msg.textContent='Выделите фразу в статье и выберите «Маркер», «Подчеркнуть» или «Цитата».';
        list.append(msg);return;
      }
      const notes=read(nKey);
      const headings=(window.__NP_UNIVERSAL_PREVIEW__?.groups||[]).map(g=>({
        ...g,node:document.getElementById(g.id)
      }));
      for(const record of saved){
        const li=document.createElement('li');li.dataset.id=record.id;
        li.className='np-w57-annotation-card';
        li.dataset.kind=record.annotation.kind;
        li.style.setProperty('--np-w57-mark',hex[record.annotation.color]||hex.amber);
        const heading=document.createElement('div');heading.className='np-w57-annotation-heading';
        const type=document.createElement('span');type.className='np-w57-annotation-type';
        type.textContent=record.annotation.kind==='marker'?'Маркер':record.annotation.kind==='underline'?'Подчёркивание':'Цитата';
        heading.append(type);
        if(record.annotation.kind!=='quote'){
          const color=document.createElement('span');color.className='np-w57-annotation-color';
          color.textContent=(colorNames[record.annotation.color]||colorNames.amber);
          heading.append(color);
        }
        li.append(heading);
        const quoteHost=document.createElement('div');quoteHost.className='np-w57-quote-host';
        const range=rangeById.get(record.id);
        const label=sourceSection(range,headings);
        const context=label?document.createElement('span'):null;
        if(context){
          context.className='np-w57-section-name';context.title=label;li.append(context);
        }
        const excerpt=appendCompactText(quoteHost,'np-w57-annotation-quote',record.text,96,String(record.id)+':quote');
        li.append(quoteHost);
        // Saved fragments are a compact index. Personal notes remain in the
        // canonical Library; this list neither duplicates nor deletes them.
        const meta=document.createElement('div');meta.className='np-w57-annotation-meta';
        const remove=document.createElement('button');remove.type='button';remove.dataset.action='delete';
        remove.textContent='Удалить';remove.setAttribute('aria-label','Удалить помету');
        const goto=document.createElement('button');goto.type='button';goto.dataset.action='goto';goto.textContent='К тексту →';
        const {note}=resolveLinked(record,notes);
        const noteFolded=fold(note?.text);
        const noteButton=note?document.createElement('button'):null;
        meta.append(remove);
        if(noteButton){
          noteButton.type='button';noteButton.dataset.action='note';
          noteButton.setAttribute('aria-label','Открыть заметку к «'+normalize(record.text).slice(0,60)+'»');
          meta.append(noteButton);
        }
        meta.append(goto);
        if(!rangeById.has(record.id)){
          goto.disabled=true;
          const warn=document.createElement('span');warn.className='np-w57-anchor-warning';
          warn.textContent='Место в статье не найдено';warn.title='Цитата сохранена. Исходный текст изменился или привязка неоднозначна.';meta.append(warn);
        }
        const snippet=normalize(record.text).slice(0,60);
        remove.setAttribute('aria-label','Удалить помету «'+snippet+'»');
        goto.setAttribute('aria-label','К тексту «'+snippet+'»');
        const labelFolded=fold(label);
        searchable.set(li,{...excerpt,context,label,labelFolded,range,time:record.savedAt||0,
          noteButton,noteFolded,fields:[excerpt.folded,noteFolded,labelFolded,fold(type.textContent),fold(heading.lastElementChild.textContent)]});
        li.append(meta);list.append(li);
      }
      sortCards();filterCards();
      if(missing)say('Часть выделений не удалось уверенно привязать. Исходные записи сохранены.');
    }
    async function save(selection,kind){
      if(!selection||!kinds.includes(kind))return null;
      const store=window.GBHighlights;
      if(typeof store?.mutateLibrary!=='function'){say('Безопасное сохранение недоступно.');return null}
      const record={
        id:'quote-w57-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
        text:selection.text,articleTitle:document.title.split(' | ')[0],
        url:location.origin+location.pathname+'#:~:text='+encodeURIComponent(normalize(selection.text).slice(0,150)),
        before:selection.anchor.prefix,after:selection.anchor.suffix,savedAt:Date.now(),
        annotation:{version:1,kind,color:currentColor,anchor:selection.anchor,noteId:null}
      };
      const result=await store.mutateLibrary([qKey,nKey],stores=>{
        const old=stores[qKey],key=store.highlightKey(record);
        if(!key)return{reason:'conflict'};
        const matches=old.filter(x=>store.highlightKey(x)===key);
        if(matches.length>1)return{reason:'duplicate'};
        if(matches.length===1){
          const previous=matches[0];
          if(old.filter(x=>x&&sameId(x.id,previous.id)).length!==1)return{reason:'duplicate'};
          // Quote and note actions reuse the same source record without removing paint.
          // An explicit marker/underline action changes the presentation in place.
          if(kind==='quote'||previous.annotation?.version!==1||
             (previous.annotation.kind===kind&&previous.annotation.color===record.annotation.color))
            return{changes:{},result:{previous}};
          const updated={...previous,kind,color:record.annotation.color,
            annotation:{...previous.annotation,kind,color:record.annotation.color}};
          return{changes:{[qKey]:old.map(x=>x===previous?updated:x)},result:{updated}};
        }
        if(old.length>=200)return{reason:'capacity'};
        if(old.some(x=>x&&sameId(x.id,record.id))||stores[nKey].some(n=>sameId(n?.quoteId,record.id)))return{reason:'id-collision'};
        const next=store.addHighlight(old,record);
        if(!next.some(x=>x?.id===record.id))return{reason:'conflict'};
        return{changes:{[qKey]:next}};
      });
      if(!result.ok){
        say(result.reason==='capacity'?'Достигнут лимит 200 цитат. Экспортируйте библиотеку перед удалением.':'Ошибка безопасного сохранения. Повторите попытку.');
        return null;
      }
      if(result.previous){say('Это место текста уже сохранено.');return result.previous}
      repaint();
      const canPaint=kind==='quote'||(typeof CSS!=='undefined'&&CSS.highlights&&typeof Highlight!=='undefined');
      say(canPaint?'Помета сохранена в библиотеке.':
        'Помета сохранена, но этот браузер не поддерживает цветное выделение в тексте.');
      return result.updated||record;
    }
    // The Product Library owns the same note list and the shared mutation lock.
    // W57 must refuse when that owner is not loaded; no independent fallback.
    const sameId=(a,b)=>a!=null&&b!=null&&String(a)===String(b);
    function resolveLinked(record,notes){
      const explicit=record.annotation?.noteId;
      const reverse=notes.filter(x=>x&&sameId(x.quoteId,record.id));
      if(explicit!=null){
        const matches=notes.filter(x=>x&&sameId(x.id,explicit));
        if(matches.length!==1)return{conflict:true,note:null};
        const note=matches[0];
        if((note.quoteId!=null&&!sameId(note.quoteId,record.id))||reverse.some(x=>x!==note))
          return{conflict:true,note:null};
        return{note};
      }
      if(reverse.length>1)return{conflict:true,note:null};
      const note=reverse[0]||null;
      if(note&&notes.filter(x=>x&&sameId(x.id,note.id)).length!==1)return{conflict:true,note:null};
      return{note};
    }
    function linkedNote(record){return resolveLinked(record,read(nKey)).note}
    function captureNoteSnapshot(record){
      const linked=linkedNote(record);
      return Object.freeze({
        quoteId:record.id,
        quoteState:JSON.stringify(record),
        noteId:linked?.id??null,
        noteState:linked?JSON.stringify(linked):null
      });
    }
    let originalNoteText='';
    function protectDraft(){
      if(editor.hidden||!pendingNoteSnapshot)return false;
      const saving=noteSaves.has(pendingNoteSnapshot);
      if(!saving&&noteText.value===originalNoteText)return false;
      section.open=true;
      window.__NP_UNIVERSAL_PREVIEW__?.openResearchForAnnotation?.();
      say(saving?'Заметка ещё сохраняется.':'Сначала сохраните или отмените открытую заметку.');
      requestAnimationFrame(()=>{editor.scrollIntoView({block:'nearest'});noteText.focus({preventScroll:true})});
      return true;
    }
    function openNoteEditor(record){
      pendingNoteId=record.id;
      pendingNoteSnapshot=captureNoteSnapshot(record);
      noteText.readOnly=false;
      section.querySelector('#npW57SaveNote').disabled=false;
      noteText.value=linkedNote(record)?.text||'';
      originalNoteText=noteText.value;
      const origin=normalize(record.text);
      editor.querySelector('.np-w57-origin').textContent=origin.length>116?origin.slice(0,113)+'…':origin;
      editor.hidden=false;section.open=true;
      window.__NP_UNIVERSAL_PREVIEW__?.openResearchForAnnotation?.();
      requestAnimationFrame(()=>noteText.focus({preventScroll:true}));
    }
    async function saveLinkedNote(record,value,openingSnapshot){
      const owner=window.GBHighlights;
      if(typeof owner?.mutateLibrary!=='function')
        return{ok:false,message:'Безопасное сохранение недоступно. Черновик остаётся в редакторе.'};
      const snapshot=openingSnapshot||captureNoteSnapshot(record);
      const result=await owner.mutateLibrary([qKey,nKey],stores=>{
        const quotes=stores[qKey],notes=stores[nKey];
        if(snapshot.noteId!=null&&!notes.some(x=>x&&sameId(x.id,snapshot.noteId)))
          return{reason:'deleted'};
        const matches=quotes.filter(x=>x&&sameId(x.id,snapshot.quoteId));
        if(matches.length!==1)return{reason:'conflict'};
        const raw=matches[0];
        const current=raw.annotation?.version===1?raw:{...raw,
          annotation:{version:0,kind:raw.kind||'marker',color:raw.color||'amber',noteId:null}};
        if(JSON.stringify(current)!==snapshot.quoteState)return{reason:'conflict'};
        const resolved=resolveLinked(current,notes),existing=resolved.note;
        if(resolved.conflict||((snapshot.noteId==null)!=(existing==null))||
          (existing&&(!sameId(snapshot.noteId,existing.id)||JSON.stringify(existing)!==snapshot.noteState)))
          return{reason:'conflict'};
        let note;
        if(existing)note={...existing,text:value};
        else{
          if(notes.length>=500)return{reason:'capacity'};
          const id='note-w57-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
          if(notes.some(x=>x&&sameId(x.id,id))||quotes.some(q=>sameId(q?.annotation?.noteId,id)))return{reason:'id-collision'};
          note={id,text:value,quoteText:raw.text,articleTitle:raw.articleTitle,
            url:raw.url,savedAt:Date.now(),quoteId:raw.id};
        }
        const changes={[nKey]:existing?notes.map(x=>x===existing?note:x):[note,...notes]};
        // Stage both arrays before writing; do not change a quote on refusal.
        // Legacy quotes without positional metadata keep their original shape.
        if(raw.annotation?.version===1&&raw.annotation.noteId!==note.id)
          changes[qKey]=quotes.map(x=>x===raw?{...raw,annotation:{...raw.annotation,noteId:note.id}}:x);
        return{changes,result:{updated:!!existing}};
      });
      if(!result.ok){
        const message=result.reason==='deleted'
          ?'Связанная заметка удалена в другой вкладке. Новая запись не создана; черновик остаётся в редакторе.'
          :result.reason==='conflict'
            ?'Заметка или её связь изменилась в другой вкладке. Ваш черновик остаётся в редакторе; скопируйте его или откройте заметку заново.'
            :result.reason==='capacity'
              ?'Лимит 500 заметок. Экспортируйте библиотеку перед добавлением.'
              :result.reason==='partial-write'
                ?'Ошибка сохранения и восстановления связи. Черновик остаётся в редакторе; экспортируйте библиотеку.'
                :'Ошибка сохранения. Черновик остаётся в редакторе.';
        return{ok:false,message};
      }
      return{ok:true,message:result.updated?'Заметка обновлена.':'Заметка сохранена в библиотеке.'};
    }
    function locate(id){
      const r=rangeById.get(id);
      if(!r)return say('Фрагмент не найден. Исходная цитата сохранена.');
      // Desktop navigation must retain the user's open saved-fragment list.
      // On narrow screens only the overlay closes; its accordion stays open.
      window.__NP_UNIVERSAL_PREVIEW__?.closeResearchForAnnotation?.();
      const el=r.startContainer.parentElement?.closest('p,li,blockquote')||r.startContainer.parentElement;
      const rect=Array.from(r.getClientRects()).find(box=>box.width&&box.height);
      const behavior=matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth';
      if(rect){
        const line=window.ReaderState?.getReadingLine?.()||innerHeight*.32;
        window.scrollBy({top:rect.top-line,behavior});
        if(typeof CSS!=='undefined'&&CSS.highlights&&typeof Highlight!=='undefined'){
          const key='np-w57-arrival',flash=new Highlight(r);
          CSS.highlights.set(key,flash);
          setTimeout(()=>{if(CSS.highlights.get(key)===flash)CSS.highlights.delete(key)},2200);
        }
      }else el?.scrollIntoView({behavior,block:'center'});
      if(el){if(!el.hasAttribute('tabindex'))el.setAttribute('tabindex','-1');el.focus?.({preventScroll:true})}
      say('Переход к выделенному фрагменту.');
    }
    // A desktop ↔ mobile transition reloads the document. Keep only the
    // unfinished edit in this tab, never add it to the saved notes index.
    const draftKey='gb:reader:note-draft:'+pathname();
    function forgetDraft(){
      try{sessionStorage.removeItem(draftKey)}catch(_){}
    }
    noteText.addEventListener('input',()=>{
      if(editor.hidden||!pendingNoteSnapshot||noteText.readOnly)return;
      if(noteText.value===originalNoteText){forgetDraft();return}
      try{
        sessionStorage.setItem(draftKey,JSON.stringify({snapshot:pendingNoteSnapshot,value:noteText.value}));
      }catch(_){
        forgetDraft();
        say('Временное хранение недоступно. Сохраните заметку перед перезагрузкой.');
      }
    });
    function restoreDraft(){
      let draft;
      try{draft=JSON.parse(sessionStorage.getItem(draftKey))}catch(_){return}
      const snapshot=draft?.snapshot;
      if(!editor.hidden||snapshot?.quoteId==null||typeof snapshot.quoteState!=='string'||
         typeof draft.value!=='string'||draft.value.length>noteText.maxLength)return;
      const matches=entries().filter(x=>sameId(x.id,snapshot.quoteId));
      const record=matches.length===1?matches[0]:null;
      const current=record&&captureNoteSnapshot(record);
      const safe=current&&current.quoteState===snapshot.quoteState&&current.noteState===snapshot.noteState&&
        current.noteId===snapshot.noteId&&!resolveLinked(record,read(nKey)).conflict;
      if(safe){
        openNoteEditor(record);
        say('Черновик восстановлен. Сохраните заметку или отмените правку.');
      }else{
        // Never rebase an earlier edit silently onto another tab’s revision.
        pendingNoteId=snapshot.quoteId;pendingNoteSnapshot=Object.freeze(snapshot);
        originalNoteText=null;
        editor.hidden=false;section.open=true;noteText.readOnly=true;
        section.querySelector('#npW57SaveNote').disabled=true;
        editor.querySelector('.np-w57-origin').textContent='Черновик доступен для копирования';
        window.__NP_UNIVERSAL_PREVIEW__?.openResearchForAnnotation?.();
        say('Цитата или заметка изменилась. Скопируйте черновик перед отменой.');
      }
      noteText.value=draft.value;
      requestAnimationFrame(()=>editor.scrollIntoView({block:'nearest'}));
    }
    function showToolbar(data){
      if(!data?.range){toolbar.hidden=true;return}
      // Native browser/extension popups have no DOM bounds. Prefer the area
      // below the selected lines. Constrain actions to the visible text column.
      const vv=window.visualViewport;
      const x=vv?.offsetLeft||0,y=vv?.offsetTop||0;
      const right=x+(vv?.width||innerWidth)-9,bottom=y+(vv?.height||innerHeight)-9;
      const top=y+9,left=x+9;
      const lines=Array.from(data.range.getClientRects()).filter(r=>
        r.width>0&&r.height>0&&r.right>left&&r.left<right&&r.bottom>top&&r.top<bottom);
      if(!lines.length){toolbar.hidden=true;return}
      const first=Math.min(...lines.map(r=>r.top)),last=Math.max(...lines.map(r=>r.bottom));
      const column=article.getBoundingClientRect();
      const start=Math.max(left,column.left),end=Math.min(right,column.right);
      if(end-start<120){toolbar.hidden=true;return}
      const width=Math.max(0,right-left);
      toolbar.style.maxWidth=Math.min(width,Math.max(0,end-start))+'px';
      toolbar.hidden=false;
      const w=toolbar.offsetWidth,h=toolbar.offsetHeight;
      const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
      const center=(Math.min(...lines.map(r=>r.left))+Math.max(...lines.map(r=>r.right)))/2;
      const mid=end-start>=w?clamp(center-w/2,start,end-w):center-w/2;
      const below=last+12,above=first-h-12;
      // Leave room above for a two-row native menu where possible. If the
      // selection spans the viewport, dock against the less occupied edge.
      const pos=below+h<=bottom?below:above>=top?Math.max(top,above-76):
        first-top>bottom-last?top:bottom-h;
      toolbar.style.left=clamp(mid,left,right-w)+'px';
      toolbar.style.top=clamp(pos,top,bottom-h)+'px';
    }
    let positionFrame=0;
    function repositionSelection(){
      if(toolbar.hidden||positionFrame)return;
      positionFrame=requestAnimationFrame(()=>{
        positionFrame=0;
        // Geometry only. Avoid re-projecting the entire chapter on every scroll.
        if(toolbar.hidden)return;
        const selection=window.getSelection();
        const range=selection?.rangeCount&&!selection.isCollapsed?selection.getRangeAt(0):null;
        showToolbar(range&&article.contains(range.commonAncestorContainer)?{range}:null);
      });
    }
    let selectFrame=0, selectionEpoch=0, selectionTimer=0;
    function dismissSelection(){
      selectionEpoch++;
      if(selectFrame)cancelAnimationFrame(selectFrame);
      clearTimeout(selectionTimer);
      selectFrame=0;toolbar.hidden=true;
    }
    function selectionChanged(){
      const epoch=++selectionEpoch;
      if(selectFrame)cancelAnimationFrame(selectFrame);
      selectFrame=requestAnimationFrame(()=>{
        selectFrame=0;
        if(window.GBReaderAnchors){showToolbar(capture(article));return}
        const sel=window.getSelection();
        if(!sel||sel.isCollapsed||!sel.rangeCount){dismissSelection();return}
        const r=sel.getRangeAt(0),url=location.href;
        const stamp=[r.startContainer,r.startOffset,r.endContainer,r.endOffset,r.toString()];
        window.GBHighlights.ensureRanges().then(()=>{
          const current=window.getSelection();
          if(epoch!==selectionEpoch||url!==location.href||!article.isConnected||!current?.rangeCount||current.isCollapsed)return;
          const live=current.getRangeAt(0);
          if(!stamp.every((value,i)=>value===[live.startContainer,live.startOffset,live.endContainer,live.endOffset,live.toString()][i]))return;
          showToolbar(capture(article));
        }).catch(()=>{if(epoch===selectionEpoch)dismissSelection()});
      });
    }
    document.addEventListener('mouseup',e=>{
      if(!e.target?.closest?.('#npW57SelectionToolbar,#npW57NotesDetails,#npUFontPanel'))selectionChanged();
    });
    document.addEventListener('touchend',e=>{
      if(!e.target?.closest?.('#npW57SelectionToolbar,#npW57NotesDetails,#npUFontPanel'))setTimeout(selectionChanged,110);
    },{passive:true});
    // Keyboard text selection (Shift + arrows) has no mouseup event.
    // Let the selection settle before trying to show contextual actions.
    document.addEventListener('selectionchange',()=>{
      clearTimeout(selectionTimer);
      selectionTimer=setTimeout(()=>{
        selectionChanged();
      },110);
    });
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){
        if(toolbar.contains(e.target)){
          if(!article.hasAttribute('tabindex'))article.tabIndex=-1;
          article.focus({preventScroll:true});
        }
        dismissSelection();return;
      }
      if(e.key==='Tab'&&!e.shiftKey&&!toolbar.hidden&&!e.defaultPrevented&&
         (e.target===document.body||e.target===article.closest('main')||article.contains(e.target))&&capture(article)){
        const first=toolbar.querySelector('[data-w57-action]:not(:disabled)');
        if(first){e.preventDefault();first.focus({preventScroll:true})}
        return;
      }
      if((e.shiftKey&&e.key.startsWith('Arrow'))||e.key==='Shift'){
        clearTimeout(selectionTimer);
        selectionTimer=setTimeout(selectionChanged,120);
      }
    });
    document.addEventListener('pointerdown',e=>{
      if(!toolbar.contains(e.target)&&!article.contains(e.target))dismissSelection();
    },true);
    document.addEventListener('scroll',repositionSelection,{passive:true,capture:true});
    window.visualViewport?.addEventListener('scroll',repositionSelection,{passive:true});
    window.visualViewport?.addEventListener('resize',repositionSelection,{passive:true});
    // Preserve native mouse selection on toolbar activation, not touch gestures.
    toolbar.addEventListener('mousedown',e=>{
      if(e.button===0&&e.target.closest('[data-w57-action]'))e.preventDefault();
    });
    let actionGeneration=0;
    toolbar.addEventListener('click',async e=>{
      const b=e.target.closest('[data-w57-action]');if(!b)return;
      const kind=b.dataset.w57Action;
      if(toolbar.hidden)return;
      const s=capture(article);
      dismissSelection();
      if(!s)return;
      // A second note request must never overwrite a dirty or saving draft,
      // or create a stray quote when the user cannot open its editor.
      if(kind==='note'&&protectDraft()){window.getSelection()?.removeAllRanges();return}
      const generation=++actionGeneration,url=location.href;
      const record=await save(s,kind==='note'?'quote':kind);
      if(!record||generation!==actionGeneration||url!==location.href||!article.isConnected)return;
      const live=capture(article);
      if(!live||!window.GBReaderAnchors?.sameRange(s.range,live.range)||s.text!==live.text)return;
      if(query.value){query.value='';filterCards()}
      if(kind==='note'&&record){
        if(protectDraft())return;
        openNoteEditor(record);
        requestAnimationFrame(()=>editor.scrollIntoView({block:'nearest'}));
      }else if(record){
        section.open=true;
        window.__NP_UNIVERSAL_PREVIEW__?.openResearchForAnnotation?.();
        rightScroll.scrollTop=0;
      }
      window.getSelection()?.removeAllRanges();
    });
    // Palette selects the color for the next explicit selection action only.
    palette.addEventListener('click',e=>{
      const button=e.target.closest('[data-color]');if(!button)return;
      currentColor=button.dataset.color;showInk();
      for(const b of palette.querySelectorAll('button')){
        const chosen=b.dataset.color===currentColor;
        b.setAttribute('aria-pressed',String(chosen));b.style.color=chosen?'#3c2c26':'transparent';
      }
      say('Выбран цвет: '+button.getAttribute('aria-label')+'.');
    });
    list.addEventListener('click',async e=>{
      const b=e.target.closest('[data-action]'),li=b?.closest('li[data-id]');if(!li)return;
      const id=li.dataset.id,action=b.dataset.action,record=entries().find(x=>sameId(x.id,id));
      if(!record)return;
      if(action==='note'){
        if(protectDraft())return;
        if(!linkedNote(record)){repaint();say('Связанная заметка недоступна.');return}
        openNoteEditor(record);
        requestAnimationFrame(()=>editor.scrollIntoView({block:'nearest'}));
        return;
      }
      if(action==='goto'){locate(record.id);return}
      if(action==='delete'){
        if(!editor.hidden&&sameId(pendingNoteId,record.id)){
          if(!protectDraft())say('Закройте заметку перед удалением цитаты.');
          return;
        }
        const owner=window.GBHighlights;
        if(typeof owner?.mutateLibrary!=='function'||typeof owner?.restoreDeleted!=='function'){say('Безопасное удаление недоступно.');return}
        const deleted=await owner.mutateLibrary([qKey],stores=>{
          const old=stores[qKey],matches=old.filter(x=>x&&sameId(x.id,id));
          if(matches.length!==1)return{reason:'conflict'};
          const entry=matches[0],current=entry.annotation?.version===1?entry:{...entry,
            annotation:{version:0,kind:entry.kind||'marker',color:entry.color||'amber',noteId:null}};
          if(JSON.stringify(current)!==JSON.stringify(record))return{reason:'conflict'};
          return{changes:{[qKey]:old.filter(x=>x!==entry)},result:{receipt:{key:qKey,entry,index:old.indexOf(entry)}}};
        });
        if(!deleted.ok){say('Не удалось безопасно удалить помету. Повторите попытку.');return}
        // An open draft is never discarded as a side effect of deletion.
        const receipt=deleted.receipt;
        lastUndo=receipt;repaint();say('');
        // Keep the receipt separate from transient palette/navigation feedback.
        const status=undoHost;
        status.hidden=false;status.textContent=linkedNote(record)?
          'Помета удалена. Заметка осталась в библиотеке. ':'Помета удалена. ';
        const undo=document.createElement('button');undo.type='button';undo.textContent='Отменить';
        undo.setAttribute('aria-label','Восстановить удалённую помету');
        let restoring=false;
        undo.addEventListener('click',async()=>{
          if(lastUndo!==receipt||restoring)return;
          restoring=true;
          const result=await owner.restoreDeleted(receipt);
          restoring=false;
          if(lastUndo!==receipt){if(result.ok)repaint();return}
          if(result.ok){
            lastUndo=null;status.hidden=true;status.replaceChildren();
            repaint();say('Помета восстановлена.');
            const back=Array.from(list.children).find(row=>row.dataset.id===id&&!row.hidden);
            (back?.querySelector('[data-action=goto]:enabled')||section.querySelector('summary')).focus();
          }
          else status.replaceChildren(document.createTextNode('Восстановление не удалось. Повторите попытку. '),undo);
        });
        status.append(undo);
        undo.focus({preventScroll:true});status.scrollIntoView({block:'nearest'});
      }
    });
    section.querySelector('#npW57CancelNote').addEventListener('click',()=>{
      const saving=pendingNoteSnapshot&&noteSaves.has(pendingNoteSnapshot);
      forgetDraft();
      pendingNoteId=null;pendingNoteSnapshot=null;noteText.value='';noteText.readOnly=false;editor.hidden=true;
      section.querySelector('#npW57SaveNote').disabled=false;
      say(saving?'Редактор закрыт. Начатое сохранение может завершиться.':'Редактирование отменено; сохранённые заметки не изменены.');
    });
    section.querySelector('#npW57SaveNote').addEventListener('click',async()=>{
      const value=noteText.value.trim(),id=pendingNoteId,snapshot=pendingNoteSnapshot;
      if(!value||id==null||!snapshot){say('Введите текст заметки.');return}
      if(noteSaves.has(snapshot))return;
      const record=entries().find(x=>sameId(x.id,id));
      if(!record){say('Исходное выделение не найдено. Текст остаётся в редакторе.');return}
      noteSaves.add(snapshot);noteText.readOnly=true;
      const button=section.querySelector('#npW57SaveNote');button.disabled=true;
      let result;
      try {result=await saveLinkedNote(record,value,snapshot);}
      catch {result={ok:false,message:'Ошибка сохранения. Черновик остаётся в редакторе.'};}
      finally {
        noteSaves.delete(snapshot);
        if(pendingNoteSnapshot===snapshot){noteText.readOnly=false;button.disabled=false;}
      }
      if(pendingNoteSnapshot!==snapshot)return;
      if(!result.ok){say(result.message);return}
      forgetDraft();
      pendingNoteId=null;pendingNoteSnapshot=null;noteText.value='';editor.hidden=true;
      // Same-tab localStorage writes never emit a storage event: update the card.
      repaint();
      say(result.message);
    });
    let libraryFrame=0;
    function onLibraryCommit(key){
      if(key!==qKey&&key!==nKey&&key!==null)return;
      if(!libraryFrame)libraryFrame=requestAnimationFrame(()=>{libraryFrame=0;repaint()});
    }
    function onExternalLibraryStorage(event) {
      if (event.storageArea !== localStorage) return;
      if (event.key === null) {
        const hadUndo = lastUndo !== null;
        lastUndo = null;
        undoHost.hidden=true;undoHost.replaceChildren();
        if (hadUndo || pendingNoteId !== null)
          say(pendingNoteId !== null
            ? 'Данные библиотеки очищены в другой вкладке. Текст заметки остаётся в редакторе.'
            : 'Данные библиотеки очищены в другой вкладке. Прежнее действие недоступно.');
      }
      onLibraryCommit(event.key);
    }
    window.addEventListener('storage',onExternalLibraryStorage);
    window.addEventListener('gb:library-committed',e=>onLibraryCommit(e.detail?.key));
    window.addEventListener('resize',repositionSelection,{passive:true});
    section.addEventListener('toggle',()=>{if(section.open&&!window.GBReaderAnchors)repaint()});
    repaint();
    requestAnimationFrame(restoreDraft);
    window.__NP_W57_ANNOTATIONS__={
      ready:true,version:1,refresh:repaint,
      count:()=>entries().length,
      orphanCount:()=>entries().filter(x=>!rangeById.has(x.id)).length
    };
    if(window.__NP_W57__)window.__NP_W57__.annotations=true;
    console.info('NP_W57_ANNOTATIONS_READY');
    return true;
  }
  let tries=0;
  function init(){if(start())return;if(++tries<300)requestAnimationFrame(init)}
  init();
})();
