'use strict';
// Consume verified deployment evidence. This module has no publication authority.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const REPO='FedorMilovanov/gb-is-my-strength',HOST='https://gospod-bog.ru';
const SHA=/^[a-f0-9]{40}$/,DIGEST=/^sha256:[a-f0-9]{64}$/;
const positive=n=>Number.isSafeInteger(n)&&n>0;
function id(v,label){assert.match(String(v??''),/^[1-9]\d*$/,label);const n=Number(v);assert(positive(n),label);return n;}
function assertRun(r,q){
  assert.equal(r.id,q.runId,'deploy run ID');
  assert.equal(r.run_attempt,q.runAttempt,'deploy attempt changed');
  assert.equal(r.name,'Deploy to GitHub Pages','canonical deploy workflow');
  assert.equal(r.path,'.github/workflows/deploy.yml','canonical deploy path');
  assert.equal(r.status,'completed','deploy completed');
  assert.equal(r.conclusion,'success','deploy successful');
  assert.equal(r.head_branch,'main','deploy main branch');
  assert.equal(r.head_repository?.full_name,REPO,'deploy repository');
  assert.match(r.head_sha,SHA,'deploy control SHA');
  if(q.controlPlaneSha)assert.equal(r.head_sha,q.controlPlaneSha,'event control SHA');
}
function artifact(a,name,r){
  assert(positive(a?.id),'artifact ID');
  assert.equal(a.name,name,'artifact name');
  assert.equal(a.expired,false,'artifact expired');
  assert.match(a.digest,DIGEST,'artifact archive digest');
  assert.equal(a.workflow_run?.id,r.id,'artifact deploy run');
  assert.equal(a.workflow_run?.head_sha,r.head_sha,'artifact control SHA');
  return {id:a.id,name:a.name,digest:a.digest};
}
function selectDeployment(r,as,q){
  assertRun(r,q);
  const prefix='release-live-deployment-'+r.id;
  const modern=as.some(a=>a.name.startsWith(prefix+'-'));
  const name=prefix+(modern?'-'+r.run_attempt:'');
  const matches=as.filter(a=>a.name===name);
  assert.equal(matches.length,1,'exact generic evidence artifact');
  return {repository:REPO,runId:r.id,runAttempt:r.run_attempt,controlPlaneSha:r.head_sha,
    format:modern?'modern':'legacy',genericArtifact:artifact(matches[0],name,r)};
}
function validateGeneric(g,s,as,r){
  assert.equal(g.result,'PASS','generic result');
  assert.equal(g.phase,'complete','generic phase');
  assert.equal(g.liveBaseUrl,HOST,'generic live origin');
  assert.equal(g.repository,s.repository,'generic repository');
  assert.equal(g.workflowRunId,s.runId,'generic deploy run');
  assert.equal(g.workflowRunAttempt,s.runAttempt,'generic deploy attempt');
  assert.equal(g.controlPlaneSha,s.controlPlaneSha,'generic control SHA');
  assert.match(g.releaseSha,SHA,'generic release SHA');
  const modern=Object.hasOwn(g,'producer');
  assert.equal(modern,s.format==='modern','legacy/modern mismatch');
  const producerAttempt=modern?g.producer?.runAttempt:s.runAttempt;
  assert(positive(producerAttempt)&&producerAttempt<=s.runAttempt,'producer attempt');
  if(modern)assert.equal(g.producer.runId,s.runId,'producer run ID');
  const candidateId=g.releaseSha+':'+s.runId+'-'+producerAttempt;
  const immutablePath='/deployments/'+g.releaseSha+'/'+s.runId+'-'+producerAttempt+'.json';
  assert.equal(g.candidate?.id,candidateId,'candidate ID');
  assert.equal(g.candidate?.immutablePath,immutablePath,'immutable path');
  assert.match(g.candidate?.digest,DIGEST,'tree digest');
  const pass=Array.isArray(g.attempts)?g.attempts.filter(x=>x?.result==='PASS'):[];
  assert.equal(pass.length,1,'exact generic PASS attempt');
  const e=pass[0].evidence;
  assert.equal(e?.currentPointer,'/deployments/current.json','generic pointer path');
  for(const [k,v] of Object.entries({releaseSha:g.releaseSha,controlPlaneSha:s.controlPlaneSha,
    candidateId,candidateDigest:g.candidate.digest,immutablePath}))assert.equal(e[k],v,'generic PASS evidence '+k);
  // Retained legacy reports also carry exact transport identity. Missing identity is not inferred.
  assert(positive(g.transportArtifact?.id),'producer transport ID');
  assert.match(g.transportArtifact.digest,DIGEST,'producer transport digest');
  const name='pages-release-candidate-'+s.runId+'-'+producerAttempt;
  const matches=as.filter(a=>a.name===name);
  assert.equal(matches.length,1,'exact producer artifact');
  const transportArtifact=artifact(matches[0],name,r);
  assert.equal(transportArtifact.id,g.transportArtifact.id,'producer transport ID mismatch');
  assert.equal(transportArtifact.digest,g.transportArtifact.digest,'producer transport digest mismatch');
  return {...s,releaseSha:g.releaseSha,producerAttempt,candidateId,candidateDigest:g.candidate.digest,immutablePath,transportArtifact};
}
function assertLiveDocument(d,e,version){
  assert.equal(d.schemaVersion,version,'live document schema');
  for(const k of ['repository','releaseSha','controlPlaneSha','immutablePath'])assert.equal(d[k],e[k],'live '+k);
  assert.equal(d.workflow?.name,'Deploy to GitHub Pages','live workflow');
  assert.equal(d.workflow?.stage,'readiness','live producer stage');
  assert.equal(d.workflow?.controlPlaneSha,e.controlPlaneSha,'live workflow control SHA');
  assert.equal(d.workflow?.runId,e.runId,'live producer run');
  assert.equal(d.workflow?.runAttempt,e.producerAttempt,'live producer attempt');
  assert.equal(d.artifact?.candidateId,e.candidateId,'live candidate ID');
  assert.equal(d.artifact?.digest,e.candidateDigest,'live tree digest');
}
async function api(relative){
  assert(process.env.GH_TOKEN,'read-only GitHub token required');
  assert.equal(process.env.GITHUB_REPOSITORY,REPO,'runner repository');
  const res=await fetch('https://api.github.com/repos/'+REPO+relative,{
    headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
    redirect:'error',signal:AbortSignal.timeout(20000)});
  assert.equal(res.status,200,'GitHub evidence lookup '+relative);
  return res.json();
}
async function getDeployment(q){
  const run=await api('/actions/runs/'+q.runId);assertRun(run,q);
  const artifacts=[];let total;
  for(let page=1;;page++){
    const d=await api('/actions/runs/'+run.id+'/artifacts?per_page=100&page='+page);
    assert(Number.isSafeInteger(d.total_count)&&d.total_count>=0,'artifact count');
    if(total===undefined)total=d.total_count;
    assert.equal(d.total_count,total,'artifact listing changed');
    assert(Array.isArray(d.artifacts),'artifact list');
    artifacts.push(...d.artifacts);assert(artifacts.length<=total,'artifact list overflow');
    if(artifacts.length===total)break;
    assert(d.artifacts.length===100,'incomplete artifact list');
  }
  assert.equal(new Set(artifacts.map(a=>a.id)).size,artifacts.length,'duplicate artifact IDs');
  return {run,artifacts,selected:selectDeployment(run,artifacts,q)};
}
const readJson=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const resolutionPath=()=>path.join(process.env.RUNNER_TEMP,'pdf-release-resolution.json');
const genericReportPath=()=>path.join(process.env.RUNNER_TEMP,'pdf-generic','release-live-deployment-contract.json');
function eventRequest(){
  const ev=readJson(process.env.GITHUB_EVENT_PATH);
  if(process.env.GITHUB_EVENT_NAME==='workflow_dispatch'){
    assert.equal(process.env.GITHUB_REF,'refs/heads/main','manual verifier must use main');
    return {runId:id(ev.inputs?.deploy_run_id,'manual deploy run'),runAttempt:id(ev.inputs?.deploy_run_attempt,'manual deploy attempt')};
  }
  assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_run','unsupported live event');
  const r=ev.workflow_run;
  const q={runId:id(r?.id,'event deploy run'),runAttempt:id(r?.run_attempt,'event deploy attempt'),controlPlaneSha:r?.head_sha};
  assertRun(r,q);return q;
}
async function loadVerifiedIdentity(){
  const current=await getDeployment(eventRequest());
  assert.deepEqual(current.selected,readJson(resolutionPath()),'generic evidence changed after resolution');
  return validateGeneric(readJson(genericReportPath()),current.selected,current.artifacts,current.run);
}
async function readLiveIdentity(expected){
  async function get(relative){
    const u=new URL(relative,HOST);u.searchParams.set('pdf_witness',String(Date.now()));
    const r=await fetch(u,{headers:{'Cache-Control':'no-cache, no-store',Pragma:'no-cache'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
    assert.equal(r.status,200,'live manifest HTTP status');return r.json();
  }
  const pointer=await get('/deployments/current.json');assertLiveDocument(pointer,expected,3);
  const manifest=await get(expected.immutablePath);assertLiveDocument(manifest,expected,4);
  assert.deepEqual(pointer.workflow,manifest.workflow,'pointer/manifest producer identity');
  return {pointer,manifest};
}
function verifySourceSha(sha){
  assert.match(sha,SHA,'exact verifier source SHA');
  const git=spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8'});
  assert.equal(git.status,0,'verifier checkout identity');
  assert.equal(git.stdout.trim(),sha,'verifier source checkout mismatch');
}
function selfTest(){
  const control='a'.repeat(40),release='b'.repeat(40),digest='sha256:'+'1'.repeat(64),archive='sha256:'+'2'.repeat(64);
  const r={id:123,run_attempt:2,name:'Deploy to GitHub Pages',path:'.github/workflows/deploy.yml',
    status:'completed',conclusion:'success',head_branch:'main',head_repository:{full_name:REPO},head_sha:control};
  const q={runId:123,runAttempt:2,controlPlaneSha:control};
  const a=(id,name)=>({id,name,digest:archive,expired:false,workflow_run:{id:123,head_sha:control}});
  const as=[a(5,'release-live-deployment-123-2'),a(6,'pages-release-candidate-123-1')],s=selectDeployment(r,as,q);
  const candidateId=release+':123-1',immutablePath='/deployments/'+release+'/123-1.json';
  const g={result:'PASS',phase:'complete',liveBaseUrl:HOST,repository:REPO,releaseSha:release,controlPlaneSha:control,
    workflowRunId:123,workflowRunAttempt:2,producer:{runId:123,runAttempt:1},candidate:{id:candidateId,digest,immutablePath},
    transportArtifact:{id:6,digest:archive},attempts:[{result:'PASS',evidence:{currentPointer:'/deployments/current.json',releaseSha:release,controlPlaneSha:control,candidateId,candidateDigest:digest,immutablePath}}]};
  const e=validateGeneric(g,s,as,r);
  const p={schemaVersion:3,repository:REPO,releaseSha:release,controlPlaneSha:control,immutablePath,
    workflow:{name:r.name,stage:'readiness',controlPlaneSha:control,runId:123,runAttempt:1},artifact:{candidateId,digest}};
  assertLiveDocument(p,e,3);assertLiveDocument({...p,schemaVersion:4},e,4);
  const lr={...r,run_attempt:1},lq={...q,runAttempt:1},la=[a(5,'release-live-deployment-123'),as[1]];
  const lg=structuredClone(g);delete lg.producer;lg.workflowRunAttempt=1;
  validateGeneric(lg,selectDeployment(lr,la,lq),la,lr);
  let negative=0;function reject(f){assert.throws(f);negative++;}
  for(const [k,v] of Object.entries({id:124,run_attempt:3,status:'in_progress',conclusion:'failure',head_branch:'other',head_sha:release,path:'.github/workflows/other.yml',head_repository:{full_name:'foreign/repo'}}))
    reject(()=>selectDeployment({...r,[k]:v},as,q));
  reject(()=>selectDeployment(r,[...as,as[0]],q));
  reject(()=>selectDeployment(r,[{...as[0],expired:true},as[1]],q));
  reject(()=>selectDeployment(r,[{...as[0],digest:'bad'},as[1]],q));
  reject(()=>selectDeployment(r,[{...as[0],workflow_run:{id:124,head_sha:control}},as[1]],q));
  reject(()=>selectDeployment(lr,[...la,as[0]],lq));
  for(const m of [
    x=>x.result='FAIL',x=>x.phase='live',x=>x.workflowRunAttempt=1,x=>x.workflowRunId=124,x=>x.repository='foreign/repo',
    x=>x.liveBaseUrl='https://example.invalid',x=>x.controlPlaneSha=release,x=>x.releaseSha='bad',
    x=>delete x.producer,x=>x.producer.runAttempt=3,x=>x.producer.runAttempt=0,x=>x.producer.runId=124,
    x=>x.candidate.id=release+':123-2',x=>x.candidate.immutablePath='/other.json',x=>x.candidate.digest='bad',
    x=>x.transportArtifact.id=7,x=>x.transportArtifact.digest=digest,x=>delete x.transportArtifact,
    x=>x.attempts.push(x.attempts[0]),x=>x.attempts[0].evidence.candidateDigest=archive
  ]){const x=structuredClone(g);m(x);reject(()=>validateGeneric(x,s,as,r));}
  reject(()=>validateGeneric(g,s,[as[0],{...as[1],expired:true}],r));
  reject(()=>validateGeneric(g,s,[...as,as[1]],r));
  for(const m of [
    x=>x.schemaVersion=2,x=>x.repository='foreign/repo',x=>x.releaseSha=control,x=>x.controlPlaneSha=release,
    x=>x.immutablePath='/other.json',x=>x.workflow.runId=124,x=>x.workflow.runAttempt=2,x=>x.workflow.stage='deploy',
    x=>x.workflow.controlPlaneSha=release,x=>x.artifact.candidateId=release+':123-2',x=>x.artifact.digest=archive
  ]){const x=structuredClone(p);m(x);reject(()=>assertLiveDocument(x,e,3));}
  console.log('PDF release identity: modern partial-rerun/rollback and legacy PASS; '+negative+' negative controls rejected');
}
// Guard against restoring the unsound first-parent skip. The production job
// deliberately runs all cases after verified deployment identity; no previous
// publication baseline is currently carried by the generic PASS report.
function checkWorkflow(source=fs.readFileSync(path.join(__dirname,'..','.github','workflows','live-mobile-print-pdf-witness.yml'),'utf8')){
  const job=source.split('\n  live-a4:\n');
  assert.equal(job.length,2,'one live PDF job');
  const steps=job[1].split('\n    steps:\n');
  assert.equal(steps.length,2,'live job steps');
  assert.doesNotMatch(steps[1],/HEAD\^|run_pdf|force_pdf|steps\.scope|--match\b/,'no unproven release-scope shortcut');
  const conditions=steps[1].split('\n').filter(l=>/^\s+if:/.test(l)).map(l=>l.trim());
  assert.deepEqual(conditions,['if: always()'],'no conditional skip in live acceptance steps');
  for(const command of ['--resolve','--prepare','npm ci','node scripts/live-mobile-print-pdf-witness.cjs'])
    assert.equal(steps[1].split(command).length,2,'one mandatory live step: '+command);
  assert.match(steps[1],/artifact-ids: \$\{\{ steps\.resolve\.outputs\.generic_artifact_id \}\}/,'exact evidence artifact');
  assert.match(steps[1],/digest-mismatch: error/,'evidence digest is mandatory');
}
function workflowSelfTest(){
  const source=fs.readFileSync(path.join(__dirname,'..','.github','workflows','live-mobile-print-pdf-witness.yml'),'utf8');
  checkWorkflow(source);
  const mutations=[
    s=>s.replace('      - run: npm ci','      - run: npm ci\n        if: false'),
    s=>s.replace('      - run: npm ci','      - run: git diff HEAD^ HEAD\n      - run: npm ci'),
    s=>s.replace('node scripts/live-mobile-print-pdf-witness.cjs','echo skipped'),
    s=>s.replace('digest-mismatch: error','digest-mismatch: warn'),
    s=>s.replace('artifact-ids:','name:'),
    s=>s.replace('node scripts/live-mobile-print-pdf-release.cjs --prepare','echo unverified'),
  ];
  for(const mutate of mutations){const changed=mutate(source);assert.notEqual(changed,source,'mutation fixture applied');assert.throws(()=>checkWorkflow(changed));}
  console.log('PDF live workflow: full acceptance path PASS; '+mutations.length+' shortcut mutations rejected');
}
async function cli(){
  switch(process.argv[2]){
    case '--self-test':selfTest();break;
    case '--check-workflow':workflowSelfTest();break;
    case '--resolve':{
      const {selected:s}=await getDeployment(eventRequest());
      fs.writeFileSync(resolutionPath(),JSON.stringify(s)+'\n');
      fs.appendFileSync(process.env.GITHUB_OUTPUT,'deploy_run_id='+s.runId+'\ndeploy_run_attempt='+s.runAttempt+'\ngeneric_artifact_id='+s.genericArtifact.id+'\n');break;
    }
    case '--prepare':{
      const e=await loadVerifiedIdentity();
      console.log('Verified exact PDF candidate '+e.candidateId+' for deploy '+e.runId+'-'+e.runAttempt);break;
    }
    default:throw Error('Unsupported PDF release identity command');
  }
}
module.exports={selectDeployment,validateGeneric,assertLiveDocument,loadVerifiedIdentity,readLiveIdentity,verifySourceSha,selfTest,checkWorkflow,workflowSelfTest};
if(require.main===module)cli().catch(e=>{console.error(e.message);process.exitCode=1;});
