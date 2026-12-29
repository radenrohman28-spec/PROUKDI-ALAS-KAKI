'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const names = ['index.html','index (1).html','kasirkita-app-original.html'];
const redact = text => String(text).replace(/sb_(?:publishable|secret)_[A-Za-z0-9_-]+/g,'[REDACTED_KEY]').replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[REDACTED_TOKEN]');
const report = {kind:'static-code-inspection-only',commit:process.env.GITHUB_SHA,dataAccess:'none',files:[]};
for(const name of names){
 const source=fs.readFileSync(name,'utf8');
 const entry={name,bytes:Buffer.byteLength(source),scripts:[]};
 for(const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
  const src=match[1].match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1]||null;
  const info={src,length:match[2].length};
  if(!src){try{new vm.Script(match[2]);info.syntax='pass'}catch(e){info.syntax=e.message}}
  entry.scripts.push(info);
 }
 if(name==='index (1).html')entry.start=redact(source.slice(0,4400));
 if(name==='kasirkita-app-original.html'){
  const at=source.search(/(?:async\s+)?function\s+initializeCloud\s*\(/);
  entry.cloudInitializer=at<0?'not found':redact(source.slice(at,at+4200));
  const inline=Array.from(source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)).find(m=>m[2].length>1000);
  entry.scriptStart=redact(inline?.[2].slice(0,1400)||'not found');
 }
 report.files.push(entry);
}
fs.mkdirSync('.diagnostics',{recursive:true});
fs.writeFileSync('.diagnostics/kasirkita-loading.json',JSON.stringify(report,null,2)+'\n');
console.log('Read-only source inspection complete; business data not accessed.');
