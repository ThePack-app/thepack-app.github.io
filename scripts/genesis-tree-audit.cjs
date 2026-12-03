// Offline comparison of two recursive GitHub git-tree API responses. No network or write access.
const fs=require('node:fs'),path=require('node:path');
const exceptions=JSON.parse(fs.readFileSync(path.join(__dirname,'../genesis-tree-exceptions.json'),'utf8'));
function index(input){
 if(!input||input.truncated!==false||!Array.isArray(input.tree)||! /^[a-f0-9]{40}$/.test(input.sha||''))throw Error('Incomplete or invalid Git tree');
 const map=new Map();for(const item of input.tree){if(item.type==='tree')continue;if(!['blob','commit'].includes(item.type)||typeof item.path!=='string'||! /^[a-f0-9]{40}$/.test(item.sha||'')||! /^[0-7]{6}$/.test(item.mode||'')||map.has(item.path))throw Error('Invalid or repeated tree entry');map.set(item.path,item)}return map;
}
function compare(original,official){
 const a=index(original),b=index(official),names=[...new Set([...a.keys(),...b.keys()])].sort(),differences=[],permitted=[],matching=[];
 for(const name of names){const l=a.get(name),r=b.get(name);if(l&&r&&l.sha===r.sha&&l.mode===r.mode&&l.type===r.type){matching.push(name);continue}
 const kind=l&&r?'different':l?'originalOnly':'officialOnly';const entry={path:name,kind};
 if(exceptions[kind].includes(name))permitted.push(entry);else differences.push(entry);
 }
 return {originalTree:original.sha,officialTree:official.sha,matchingFiles:matching.length,permittedDifferences:permitted,unexpectedDifferences:differences,consistent:differences.length===0,releaseAuthorized:false};
}
module.exports={compare};
if(require.main===module){try{const result=compare(JSON.parse(fs.readFileSync(process.argv[2],'utf8')),JSON.parse(fs.readFileSync(process.argv[3],'utf8')));console.log(JSON.stringify(result,null,2));if(!result.consistent)process.exitCode=1}catch(e){console.error(e.message);process.exitCode=2}}
