// Evaluate exported GitHub Actions run lists for exact candidate SHAs. No network, no deploy.
const fs=require('node:fs'),path=require('node:path');
const policy=JSON.parse(fs.readFileSync(path.join(__dirname,'../genesis-release-policy.json'),'utf8'));
function evaluate(repo,sha,runs){
 if(!policy.repositories.includes(repo)||! /^[a-f0-9]{40}$/.test(sha)||!Array.isArray(runs))throw Error('Invalid candidate evidence');
 const checks=policy.requiredWorkflows.map(name=>{
  const matches=runs.filter(r=>r.name===name&&r.head_sha===sha&&r.head_branch===policy.candidateBranch).sort((a,b)=>Number(b.run_number||0)-Number(a.run_number||0)||Number(b.run_attempt||0)-Number(a.run_attempt||0)||Number(b.id||0)-Number(a.id||0));
  const latest=matches[0];return {name,runId:latest?.id??null,status:!latest?'missing':latest.status==='completed'?latest.conclusion||'unknown':latest.status||'unknown'};
 });
 return {repo,sha,checks,automatedReady:checks.every(c=>c.status==='success')};
}
function report(inputs){const repos=policy.repositories.map(repo=>{const i=inputs.find(x=>x.repo===repo);if(!i)throw Error('Missing '+repo);return evaluate(repo,i.sha,i.runs)});return {repositories:repos,automatedReady:repos.every(r=>r.automatedReady),manualGates:policy.manualGates.map(name=>({name,status:'unverified'})),releaseAuthorized:false,automaticPromotion:false}}
module.exports={evaluate,report};
if(require.main===module){try{const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const result=report(input);console.log(JSON.stringify(result,null,2));if(!result.automatedReady)process.exitCode=1}catch(e){console.error(e.message);process.exitCode=2}}
