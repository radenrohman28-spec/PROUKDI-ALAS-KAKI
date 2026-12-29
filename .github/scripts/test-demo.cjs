'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require(path.join(process.env.DEMO_DEPS,'node_modules/playwright'));
const report={kind:'isolated-no-login-demo-tests',liveAccountsUsed:false,liveDatabaseAccessed:false,cases:[]};
const root=process.cwd(),server=http.createServer((req,res)=>{try{let name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(name==='/')name='/index.html';const file=path.resolve(root,'.'+name);if(!file.startsWith(root+path.sep))throw Error('path');const body=fs.readFileSync(file);res.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(body)}catch{res.writeHead(404).end('Not found')}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true});
 try{
  for(const width of [1280,390,360]){
   const context=await browser.newContext({viewport:{width,height:844}}),external=[],requests=[],errors=[];
   await context.route('**/*',route=>{const url=route.request().url();requests.push(url);if(!url.startsWith(base+'/')){external.push(url);return route.abort()}return route.continue()});
   await context.addInitScript(()=>{
    const proto=Storage.prototype,get=proto.getItem,set=proto.setItem;
    set.call(localStorage,'kasirkita-footwear-v2','PRODUCTION_SENTINEL_UNTOUCHED');
    set.call(localStorage,'sb-demo-auth-token','AUTH_SENTINEL_UNTOUCHED');
    window.__originalStorageSnapshot=()=>[get.call(localStorage,'kasirkita-footwear-v2'),get.call(localStorage,'sb-demo-auth-token')];
    window.__demoStorageAccess=[];
    for(const operation of ['getItem','setItem','removeItem','clear','key']){const original=proto[operation];proto[operation]=function(...args){window.__demoStorageAccess.push({operation,key:String(args[0])});if(operation==='clear'||operation==='key'||!String(args[0]).startsWith('kasirkita-demo-'))throw Error('Demo attempted non-demo storage access: '+operation+' '+args[0]);return original.apply(this,args)}}
   });
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
   page.on('dialog',dialog=>dialog.accept());
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#demo-banner').waitFor({state:'visible',timeout:10000});
   const inner=page.frames().find(f=>f!==page.mainFrame());assert.ok(inner,'Demo iframe exists');
   await inner.waitForFunction(()=>typeof window.kasirDemoInfo==='function'&&!!document.querySelector('.app'),null,{timeout:12000});
   let info=await inner.evaluate(()=>window.kasirDemoInfo());assert.ok(info.sample&&info.localOnly&&info.products>0&&info.recipes>0);
   assert.equal(await inner.locator('input[type=password]').count(),0);
   assert.ok(!requests.some(u=>/kasirkita-app-original|index%20\(1\)|supabase|auth\/v1/.test(u)),'Demo must not request original authenticated app or cloud');
   for(const destination of ['products','recipes','staff','reports','settings']){
    const exists=await inner.locator('[data-action="nav"][data-page="'+destination+'"]').count();assert.ok(exists,'Route '+destination+' exists');
    const visible=inner.locator('[data-action="nav"][data-page="'+destination+'"]:visible').first();
    if(await visible.count())await visible.click();else await inner.locator('[data-action="nav"][data-page="'+destination+'"]').first().evaluate(el=>el.click());
    assert.equal(await inner.evaluate(()=>window.kasirDemoInfo().page),destination);
    assert.ok((await inner.locator('body').innerText()).trim().length>100,'Page is not blank');
   }
   const name=inner.locator('#settings-form [name="name"]');await name.fill('Contoh Demo Uji');
   await inner.locator('#settings-form').evaluate(form=>form.requestSubmit());
   assert.equal(await inner.evaluate(()=>window.kasirDemoInfo().store),'Contoh Demo Uji');
   await page.reload({waitUntil:'domcontentloaded'});
   const after=page.frames().find(f=>f!==page.mainFrame());
   await after.waitForFunction(()=>typeof window.kasirDemoInfo==='function',null,{timeout:12000});
   assert.equal(await after.evaluate(()=>window.kasirDemoInfo().store),'Contoh Demo Uji','Demo edits persist locally across reload');
   await page.locator('#demo-reset').click();
   await after.waitForFunction(()=>window.kasirDemoInfo().store==='Contoh Produksi Alas Kaki');
   const dimensions=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(dimensions.scroll<=dimensions.width+1,'Outer page fits viewport');
   const frames=[];for(const frame of page.frames())frames.push(await frame.evaluate(()=>({storage:window.__demoStorageAccess||[],snapshot:window.__originalStorageSnapshot?.()})));
   for(const frame of frames){assert.deepEqual(frame.snapshot,['PRODUCTION_SENTINEL_UNTOUCHED','AUTH_SENTINEL_UNTOUCHED']);assert.ok(frame.storage.every(x=>x.key.startsWith('kasirkita-demo-')))}
   assert.deepEqual(errors,[]);
   assert.ok(!external.some(u=>/supabase|auth\/v1|rest\/v1/.test(u)));
   report.cases.push({width,pass:true,noLogin:true,sampleProducts:info.products,sampleRecipes:info.recipes,navigation:true,localEditReloadReset:true,productionStorageUntouched:true,cloudRequests:0});
   await context.close();
  }
  const originals=JSON.parse(fs.readFileSync('.diagnostics/demo-original-hashes.json','utf8'));
  for(const [file,hash] of Object.entries(originals))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash);
  report.originalAuthenticatedFilesUnchanged=true;report.success=true;
 }catch(error){report.success=false;report.error=String(error.stack||error);process.exitCode=1}
 finally{fs.mkdirSync('.diagnostics',{recursive:true});fs.writeFileSync('.diagnostics/demo-result.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
