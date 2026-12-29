'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const {chromium} = require(path.join(process.env.STARTUP_DEPS, 'node_modules/playwright'));
const report = {kind:'isolated-startup-browser-tests',liveUserLoginTested:false,businessDataAccessed:false,cases:[]};
const root = process.cwd();
const server = http.createServer((request,response)=>{
  try {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(request.url,'http://localhost').pathname));
    if(!file.startsWith(root + path.sep)){response.writeHead(403).end();return;}
    const body=fs.readFileSync(file);
    response.writeHead(200, {'Content-Type':file.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(body);
  } catch {response.writeHead(404).end('Not found');}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  async function isolated(options={}){
    const context=await browser.newContext({viewport:options.viewport||{width:1280,height:800}});
    await context.addInitScript(()=>localStorage.setItem('kasir-startup-storage-sentinel','tetap-ada'));
    await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
    return context;
  }
  try {
    const baselineContext=await isolated();
    await baselineContext.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',()=>new Promise(()=>{}));
    const baseline=await baselineContext.newPage();
    await baseline.goto(base+'/.startup-test/baseline.html',{waitUntil:'commit'});
    await baseline.waitForTimeout(600);
    assert.equal(await baseline.locator('input[type=password]').count(),0);
    report.cases.push({name:'Original blocking CDN reproduces missing login screen',pass:true,body:(await baseline.locator('body').innerText()).slice(0,140)});
    await baselineContext.close();
    for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
      const context=await isolated({viewport});const page=await context.newPage();const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(base+'/index.html',{waitUntil:'domcontentloaded'});
      const password=page.frameLocator('#app').locator('input[type=password]');
      await password.first().waitFor({state:'visible',timeout:10000});
      assert.equal(await page.evaluate(()=>localStorage.getItem('kasir-startup-storage-sentinel')),'tetap-ada');
      assert.deepEqual(errors,[]);
      report.cases.push({name:'Login with external hosts unavailable at '+viewport.width+'px',pass:true,storedDataPreserved:true});
      await context.close();
    }
    const missingContext=await isolated();
    await missingContext.route('**/assets/vendor/supabase-2.121.0.js',route=>route.abort());
    const missing=await missingContext.newPage();
    await missing.goto(base+'/kasirkita-app-original.html',{waitUntil:'domcontentloaded'});
    await missing.getByText('Pustaka koneksi belum termuat.',{exact:false}).first().waitFor({state:'visible',timeout:5000});
    report.cases.push({name:'Missing library shows actionable error instead of permanent loading',pass:true});
    await missingContext.close();
    const hungContext=await isolated();
    await hungContext.route('**/assets/vendor/supabase-2.121.0.js',route=>route.fulfill({contentType:'text/javascript',body:'window.supabase={createClient:function(){return {auth:{onAuthStateChange:function(){},getSession:function(){return new Promise(function(){})}}}}};'}));
    const hung=await hungContext.newPage();
    await hung.goto(base+'/kasirkita-app-original.html',{waitUntil:'domcontentloaded'});
    await hung.getByText('Batas waktu saat memeriksa sesi login.',{exact:false}).first().waitFor({state:'visible',timeout:19000});
    assert.equal(await hung.evaluate(()=>localStorage.getItem('kasir-startup-storage-sentinel')),'tetap-ada');
    report.cases.push({name:'Unresponsive session times out without clearing storage',pass:true});
    await hungContext.close();
    const blockedContext=await isolated();
    await blockedContext.route('**/assets/vendor/supabase-2.121.0.js',()=>new Promise(()=>{}));
    const blocked=await blockedContext.newPage();
    await blocked.goto(base+'/kasirkita-app-original.html',{waitUntil:'commit'});
    await blocked.getByRole('button',{name:'Muat ulang aplikasi'}).waitFor({state:'visible',timeout:21000});
    assert.equal(await blocked.evaluate(()=>localStorage.getItem('kasir-startup-storage-sentinel')),'tetap-ada');
    report.cases.push({name:'Unresponsive local asset shows recovery button',pass:true});
    await blockedContext.close();
    report.success=true;
  } catch(error){report.success=false;report.error=String(error.stack||error);process.exitCode=1;}
  finally {
    fs.mkdirSync('.diagnostics',{recursive:true});
    fs.writeFileSync('.diagnostics/kasirkita-startup-result.json',JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report,null,2));
    await browser.close();await new Promise(resolve=>server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
