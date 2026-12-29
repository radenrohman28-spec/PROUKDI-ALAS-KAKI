'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const files=['kasirkita-app-original.html','index (1).html'];
const fingerprint=()=>Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
const before=fingerprint();
let app=fs.readFileSync(files[0],'utf8'),wrapper=fs.readFileSync(files[1],'utf8');
assert.ok(app.includes('function initializeCloud(){'));
assert.ok(wrapper.includes('kasirkita-app-original.html'));
const namespace=s=>s.replaceAll('kasirkita-','kasirkita-demo-');
app=namespace(app);wrapper=namespace(wrapper.replaceAll('kasirkita-app-original.html','demo-app.html'));
app=app.replace(/<script\b[^>]*\bsrc\s*=\s*["'][^"']+["'][^>]*>[\s\S]*?<\/script\s*>/gi,'');
const label=/function cloudStatusLabel\(\)\{[^\n]*?\}/;
assert.ok(label.test(app));
app=app.replace(label,"function cloudStatusLabel(){return 'Mode demo • tersimpan di perangkat ini, bukan cloud'}");
const boot='initializeCloud();';
assert.equal(app.split(boot).length,2);
const demoBoot=`
function prepareDemoData(){db=initial();db.demoOrigin=true;db.settings.name='Contoh Produksi Alas Kaki';}
if(!db.demoOrigin)prepareDemoData();
cloudState.client=null;cloudState.user=null;cloudState.ready=true;cloudState.status='demo';cloudState.dirty=false;
window.kasirDemoReset=function(){prepareDemoData();modal=null;page='dashboard';persist();render();};
window.kasirDemoInfo=function(){return {sample:true,localOnly:true,products:db.products.length,recipes:(db.recipes||[]).length,staff:(db.staff||[]).length,page,store:db.settings.name};};
document.addEventListener('click',function(event){const button=event.target.closest?.('[data-action]');if(button&&/^(cloud-|signout|logout)/.test(button.dataset.action||'')){event.preventDefault();event.stopImmediatePropagation();toast('Ini mode demo lokal. Login dan sinkronisasi cloud tidak dijalankan.');}},true);
persist();render();`;
app=app.replace(boot,demoBoot);
app=app.replace(/\blocalStorage\b/g,'kasirDemoStorage');wrapper=wrapper.replace(/\blocalStorage\b/g,'kasirDemoStorage');
const storageGuard=`<script>(function(){var raw;try{raw=window.localStorage}catch(e){}var cache={},known=['kasirkita-demo-footwear-v2'];function check(key){key=String(key);if(!key.startsWith('kasirkita-demo-'))throw Error('Penyimpanan di luar demo tidak diizinkan');return key}function keys(){return known.filter(function(key){return api.getItem(key)!==null})}var api={getItem:function(key){key=check(key);try{return raw?raw.getItem(key):(cache[key]??null)}catch(e){return cache[key]??null}},setItem:function(key,value){key=check(key);if(!known.includes(key))known.push(key);cache[key]=String(value);try{if(raw)raw.setItem(key,String(value))}catch(e){}},removeItem:function(key){key=check(key);delete cache[key];try{if(raw)raw.removeItem(key)}catch(e){}},clear:function(){known.forEach(function(key){api.removeItem(key)})},key:function(index){return keys()[Number(index)]??null}};Object.defineProperty(api,'length',{get:function(){return keys().length}});window.kasirDemoStorage=api})();</script>`;
app=app.replace(/<head\b[^>]*>/i,m=>m+storageGuard);wrapper=wrapper.replace(/<head\b[^>]*>/i,m=>m+storageGuard);
const csp=connect=>`<meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src ${connect}; object-src 'none'; base-uri 'none'; form-action 'none'">`;
app=app.replace(/<head\b[^>]*>/i,m=>m+'\n'+csp("'none'"));
app=app.replace('</head>','<style>[data-action^="cloud-"],[data-action="signout"],[data-action="logout"]{display:none!important}</style></head>');
wrapper=wrapper.replace(/<head\b[^>]*>/i,m=>m+'\n'+csp("'self'"));
const banner=`<header id="demo-banner" role="banner"><div><strong>DEMO TANPA LOGIN</strong><span>Data contoh • hanya di perangkat ini • bukan data usaha asli</span></div><button type="button" id="demo-reset">Ulangi demo</button></header>`;
const style=`<style>/* Existing production UI is retained; this strip distinguishes local sample data. */#demo-banner{position:fixed;inset:0 0 auto;z-index:100000;min-height:76px;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:#fff4d6;border-bottom:1px solid #e2bf68;color:#4d3a12;font:14px/1.35 system-ui,sans-serif}#demo-banner div{min-width:0}#demo-banner strong,#demo-banner span{display:block}#demo-banner span{font-size:12px;margin-top:3px}#demo-reset{font:600 13px system-ui,sans-serif;min-height:44px;max-width:110px;padding:8px 12px;border:1px solid #a37d23;border-radius:9px;background:#fff;color:#4d3a12;cursor:pointer}#demo-reset:focus-visible{outline:3px solid #4d3a12;outline-offset:2px}iframe#app{position:fixed!important;inset:76px 0 0!important;width:100%!important;height:calc(100dvh - 76px)!important;border:0}@media(max-width:380px){#demo-banner{padding:8px;gap:6px}#demo-banner span{font-size:11px}}</style>`;
wrapper=wrapper.replace('</head>',style+'</head>').replace(/<body\b[^>]*>/i,m=>m+banner);
wrapper=wrapper.replace('</body>',`<script>document.getElementById('demo-reset').addEventListener('click',function(){if(confirm('Kembalikan semua percobaan demo ke data contoh awal? Data usaha asli tidak akan diubah.'))document.getElementById('app').contentWindow.kasirDemoReset();});</script></body>`);
const entry=`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Demo KasirKita — Produksi Alas Kaki</title></head><body><p>Membuka demo produksi alas kaki… <a href="./demo.html">Buka demo</a></p><script>window.location.replace('./demo.html');</script></body></html>`;
for(const [file,text] of [['demo-app.html',app],['demo.html',wrapper],['index.html',entry]]){
 for(const m of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi))if(!/\bsrc\s*=/.test(m[1]))new vm.Script(m[2],{filename:file});
 fs.writeFileSync(file,text);
}
assert.deepEqual(fingerprint(),before,'Authenticated production files must remain unchanged.');
fs.mkdirSync('.diagnostics',{recursive:true});
fs.writeFileSync('.diagnostics/demo-original-hashes.json',JSON.stringify(before,null,2)+'\n');
console.log('Created isolated sample-data demo. Original authenticated application and wrapper unchanged.');
