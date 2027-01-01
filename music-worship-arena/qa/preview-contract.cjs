'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
function run(load, assert) {
  var img={src:'img/psalms.jpg',getAttribute:function(){return this.src;},setAttribute:function(k,v){this.src=v;},classList:{add:function(){},remove:function(){}}}, cap={textContent:''}, timers=new Map(),seq=0;
  function row(n,t,src){return {dataset:{img:src},querySelector:function(s){return {textContent:s.endsWith('__n')?n:t};},addEventListener:function(e,f){this[e]=f;}};}
  var a=row('02','Ветхий Завет','img/ot.jpg'),b=row('03','Храмовое пение','img/ot.jpg'),c=row('01','Псалтирь','img/psalms.jpg');
  var doc={getElementById:function(id){return id==='hPreviewImg'?img:cap;},querySelectorAll:function(){return [a,b,c];}};
  var win={matchMedia:function(){return {matches:false};},setTimeout:function(f){timers.set(++seq,f);return seq;},clearTimeout:function(id){timers.delete(id);}};
  load('music/js/home.js',{document:doc,window:win});
  a.mouseenter();b.focus();timers.forEach(function(f){f();});timers.clear();
  assert(cap.textContent==='03 · Храмовое пение','latest caption wins for same image');
  assert(img.src==='img/ot.jpg','latest image shown');
  c.mouseenter();b.mouseenter();timers.forEach(function(f){f();});timers.clear();
  assert(img.src==='img/ot.jpg' && cap.textContent==='03 · Храмовое пение','cancel pending swap when returning to displayed image');
  var values=new Map([['gb:reader-preferences:v1',JSON.stringify({theme:'sepia',fontScale:1.2})],['gb:rail:folded','1'],['gb:arena:music:preferences:v1',JSON.stringify({futureField:42})]]),writes=[];
  var storage={getItem:function(k){return values.get(k)||null;},setItem:function(k,v){writes.push(k);values.set(k,v);}};
  var d={documentElement:{setAttribute:function(){}},getElementById:function(){return null;},addEventListener:function(){}};
  var w={matchMedia:function(){return {matches:false};}};
  load('music/js/preview-ui.js',{document:d,window:w,localStorage:storage});
  var ui=w.GBMusicPreview,p=ui.preferences();
  assert(p.theme==='sepia' && p.fontScale===1.2,'read canonical initial preferences');
  assert(writes.length===0,'no writes during initialization');
  ui.setPreferences({theme:'dark'});ui.setBookmark('a',true);
  assert(ui.getBookmark('a') && !ui.getBookmark('b'),'bookmark identity');
  assert(JSON.parse(values.get('gb:arena:music:preferences:v1')).futureField===42,'preserve unknown preview fields');
  assert(JSON.parse(values.get('gb:reader-preferences:v1')).theme==='sepia' && values.get('gb:rail:folded')==='1','production keys unchanged');
  assert(writes.every(function(k){return k.startsWith('gb:arena:music:');}),'writes are preview-only');
  assert(ui.preferences().theme==='dark' && ui.preferences().fontScale===1.2,'shared preview preference patch');
}

run((name,globals)=>vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',name),'utf8'),globals,{filename:name}),assert.ok);
console.log('Arena preview contracts PASS');
