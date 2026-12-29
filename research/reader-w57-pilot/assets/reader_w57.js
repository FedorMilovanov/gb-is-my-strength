/* ARGON W57: one geometry axis and canonical Product typography.
   Real Product actions are not cloned. Integrates only in ?reader-pilot=1. */
(()=>{'use strict';
  const $=s=>document.querySelector(s);
  const body=document.body;
  const choices={
    size:{sm:.9,md:1,lg:1.1,xl:1.2},
    spacing:{normal:'normal',relaxed:'relaxed'},
    width:{normal:'normal',wide:'wide'},
    font:{lora:'lora',cormorant:'cormorant'}
  };
  const valid=()=>body.classList.contains('np-u-preview')&&!!$('#npUResearch .np-u-right-scroll');
  function begin(){
    if(body.classList.contains('np-w57-ready'))return true;
    if(!valid())return false;
    const rightScroll=$('#npUResearch .np-u-right-scroll');
    const fontPanel=$('#npUFontPanel');
    const fontControls=fontPanel?.querySelector('.np-u-type-options');
    if(!rightScroll||!fontPanel||!fontControls||!window.GBReaderPreferences)return false;
    const canon=window.GBReaderPreferences;
    // One owner of reading preferences: existing LEFT native Gill/Hermenevtika
    // settings dialogs. Do not create the former duplicate right accordion.
    // The old ARGON font panel remains hidden as a legacy compatibility node.
    fontPanel.hidden=true;
    const leftSettings=document.querySelector('#gillSettingsOverlay .toc-sheet__body')||
      document.querySelector('#hmSettings .hmset-scroll');
    const gillFontAnchor=document.querySelector('#gillFontDots')?.closest('.setting-group');
    const articleFontAnchor=document.querySelector('#hmFontLabel')?.closest('.hmset-group');
    const familyHost=leftSettings&&document.createElement('section');
    if(familyHost){
      familyHost.id='npW58FontFamily';
      familyHost.className='np-w58-family-group';
      familyHost.setAttribute('role','group');
      familyHost.setAttribute('aria-labelledby','npW58FontFamilyTitle');
      familyHost.innerHTML=
        '<div class="np-w58-group-head"><span id="npW58FontFamilyTitle">Гарнитура текста</span>'+
        '<small>Характер книжного шрифта</small></div>'+
        '<div class="np-w58-family-options">'+
        '<button type="button" data-np-w58-family="lora" aria-pressed="false">'+
        '<span class="np-w58-family-sample" aria-hidden="true">Аа</span>'+
        '<span class="np-w58-family-name">Lora<small>Спокойная и чёткая</small></span></button>'+
        '<button type="button" data-np-w58-family="cormorant" aria-pressed="false">'+
        '<span class="np-w58-family-sample" aria-hidden="true">Аа</span>'+
        '<span class="np-w58-family-name">Cormorant<small>Классическая книжная</small></span></button>'+
        '</div><div class="np-w58-reading-preview" aria-label="Предпросмотр гарнитуры">'+
        '<span>ПРЕДПРОСМОТР</span><p>Слово истины открывается внимательному читателю.</p></div>';
      if(gillFontAnchor)gillFontAnchor.before(familyHost);
      else if(articleFontAnchor)articleFontAnchor.before(familyHost);
      else leftSettings.prepend(familyHost);
      familyHost.addEventListener('click',event=>{
        const button=event.target.closest('[data-np-w58-family]');
        if(!button)return;
        const fontFamily=button.dataset.npW58Family;
        if(fontFamily==='lora'||fontFamily==='cormorant')
          canon.set({fontFamily},{source:'w58-left-settings'});
      });
    }
    // Desktop Gill already has the settings button in the native left rail.
    // Other article layouts (and mobile left TOC) get an explicit left entry.
    const leftFooter=document.querySelector('#npUOutline .np-u-left-foot');
    if(leftFooter&&!document.getElementById('npW58LeftSettings')){
      const leftOpen=document.createElement('button');
      leftOpen.id='npW58LeftSettings';leftOpen.type='button';
      leftOpen.className='np-w58-left-settings-open';
      leftOpen.setAttribute('aria-label','Настройки чтения');
      leftOpen.title='Настройки чтения';
      leftOpen.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+
        '<path d="M4 7h16M4 12h16M4 17h16"/>'+
        '<circle cx="9" cy="7" r="2" fill="var(--np-u-paper,#fff)"/>'+
        '<circle cx="16" cy="12" r="2" fill="var(--np-u-paper,#fff)"/>'+
        '<circle cx="11" cy="17" r="2" fill="var(--np-u-paper,#fff)"/></svg>'+
        '<span>Настройки чтения</span>';
      leftFooter.prepend(leftOpen);
      leftOpen.addEventListener('click',()=>{
        const original=document.getElementById('railSettingsBtn')||
          document.getElementById('mobSettingsBtn')||
          document.getElementById('hrailSettingsBtn')||
          document.getElementById('hmSettingsBtn');
        // Mobile native settings must sit ABOVE the left TOC, not behind it.
        // Close the existing left drawer through its own backdrop event owner
        // before opening the canonical native sheet, never clone a settings UI.
        if(document.querySelector('#npUniversalDemo.np-u-show-left'))
          document.getElementById('npUBackdrop')?.click();
        requestAnimationFrame(()=>original?.click());
      });
    }
    // If user selected a non-default ARGON font in the old pilot, migrate once,
    // but never erase an explicit canonical choice.
    const migrationKey='np-w57-prefs-migrated-v1';
    if(!localStorage.getItem(migrationKey)){
      let legacy=null;
      try{legacy=JSON.parse(localStorage.getItem('np-u-argon-reading-v1')||'null')}catch(_){}
      const current=canon.get();
      const patch={};
      if(legacy&&typeof legacy==='object'){
        if(current.fontFamily==='lora'&&legacy.font==='cormorant')patch.fontFamily='cormorant';
        if(current.fontScale===1&&choices.size[legacy.size]&&legacy.size!=='md')
          patch.fontScale=choices.size[legacy.size];
        if(current.lineHeight==='normal'&&legacy.spacing==='relaxed')patch.lineHeight='relaxed';
        if(current.measure==='normal'&&legacy.width==='wide')patch.measure='wide';
      }
      if(Object.keys(patch).length)canon.set(patch,{source:'argon-w57-migrate'});
      try{localStorage.setItem(migrationKey,'1')}catch(_){}
    }
    const nearest=(scale)=>{
      const arr=Object.entries(choices.size);
      arr.sort((a,b)=>Math.abs(a[1]-scale)-Math.abs(b[1]-scale));
      return arr[0][0];
    };
    function syncTypography(){
      const v=canon.get();
      body.dataset.npUFont=v.fontFamily||'lora';
      body.style.setProperty('--np-w57-reading-measure',
        v.measure==='narrow'?'576px':v.measure==='wide'?'736px':'688px');
      const selection={
        font:v.fontFamily||'lora',
        size:nearest(v.fontScale),
        spacing:v.lineHeight==='relaxed'?'relaxed':'normal',
        width:v.measure==='wide'?'wide':'normal'
      };
      for(const [type,value] of Object.entries(selection)){
        for(const el of fontPanel.querySelectorAll('[data-np-u-type-'+type+']')){
          el.setAttribute('aria-pressed',String(el.getAttribute('data-np-u-type-'+type)===value));
        }
      }
      if(familyHost){
        familyHost.dataset.fontFamily=v.fontFamily||'lora';
        for(const b of familyHost.querySelectorAll('[data-np-w58-family]'))
          b.setAttribute('aria-pressed',String(b.dataset.npW58Family===v.fontFamily));
        familyHost.querySelector('.np-w58-reading-preview')?.style.setProperty(
          'font-family',v.fontFamily==='cormorant'
            ? "'Cormorant Garamond',Georgia,serif" : "'Lora',Georgia,serif");
      }
    }
    fontPanel.addEventListener('click',e=>{
      const b=e.target.closest('[data-np-u-type-font],[data-np-u-type-size],'+
        '[data-np-u-type-spacing],[data-np-u-type-width]');
      if(!b)return;
      const patch={};
      if(b.dataset.npUTypeFont)patch.fontFamily=b.dataset.npUTypeFont;
      if(b.dataset.npUTypeSize)patch.fontScale=choices.size[b.dataset.npUTypeSize]||1;
      if(b.dataset.npUTypeSpacing)patch.lineHeight=choices.spacing[b.dataset.npUTypeSpacing]||'normal';
      if(b.dataset.npUTypeWidth)patch.measure=choices.width[b.dataset.npUTypeWidth]||'normal';
      if(Object.keys(patch).length)canon.set(patch,{source:'argon-w57-panel'});
      syncTypography();
    });
    if(typeof canon.subscribe==='function')canon.subscribe(syncTypography);
    window.addEventListener('storage',e=>{
      if(e.key===canon.storageKey)syncTypography();
    });
    syncTypography();
    // The two 44px floating actions use the same right-based CSS reference
    // as the 40px real reading tools. No self-measurement, custom X property,
    // or viewport-width/scrollbar-width discrepancy is needed.
    body.classList.add('np-w57-ready');
    window.__NP_W57__={ready:true,version:'57',canonicalPrefs:true,annotations:false};
    console.info('NP_W57_CORE_READY');
    return true;
  }
  let attempts=0;
  function gate(){if(begin())return;if(++attempts<300)requestAnimationFrame(gate)}
  gate();
})();
