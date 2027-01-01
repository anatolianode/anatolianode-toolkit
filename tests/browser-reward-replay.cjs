// Run with installed Playwright: node tests/browser-reward-replay.cjs
const playwright=require('playwright');
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const engine=process.env.BROWSER_ENGINE||'chromium';
if(!['chromium','webkit'].includes(engine))throw Error('Unsupported browser engine');
(async()=>{
 const root=path.resolve(__dirname,'../docs');
 const server=http.createServer(async(req,res)=>{
   try{const p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(root+path.sep)){res.writeHead(403).end();return}
     const body=await fs.readFile(p),ext=path.extname(p);res.setHeader('Content-Type',ext==='.html'?'text/html':ext==='.css'?'text/css':'text/javascript');res.end(body);
   }catch{res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
   browser=await playwright[engine].launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
   const {rewardSample}=await import('../docs/reward-replay.mjs');
   for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
     const page=await browser.newPage({viewport,acceptDownloads:true});const errors=[],external=[];
     page.on('pageerror',e=>errors.push(e.message));
     await page.route('**/*',async route=>{if(!route.request().url().startsWith(base+'/')){external.push(route.request().url());return route.abort()}return route.continue()});
     await page.goto(base+'/reward-replay.html');
     await page.getByRole('button',{name:'Load synthetic example'}).click();
     assert.match(await page.locator('#status').textContent(),/Synthetic example/);
     assert.equal(await page.locator('#intervals details').count(),2);
     assert.equal(await page.locator('#transfers tr').count(),3);
     await page.locator('#intervals details summary').first().click();
     assert.match(await page.locator('#intervals details').first().textContent(),/Expected 100/);
     const [report]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export report'}).click()]);
     const output=JSON.parse(await fs.readFile(await report.path(),'utf8'));assert.equal(output.inputKind,'synthetic');assert.equal(output.totalCredited,'180');
     assert.deepEqual(output.transfers[0].allocations,[{interval:1,credit:'40'},{interval:2,credit:'40'}]);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'No page overflow');
     const [example]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download example input'}).click()]);
     assert.equal(JSON.parse(await fs.readFile(await example.path(),'utf8')).format,'anatolianode-reward-replay-v1');
     await page.getByRole('button',{name:'Clear all'}).click();
     assert.equal(await page.locator('#result').isVisible(),false);assert.equal(await page.locator('#export').isDisabled(),true);assert.equal(await page.locator('#transfers tr').count(),0);
     await page.locator('#file').setInputFiles({name:'evidence.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(rewardSample()))});
     await page.getByRole('button',{name:'Analyze evidence'}).click();
     await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Imported normalized evidence'));
     assert.equal(await page.locator('#intervals details').count(),2);
     const [imported]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export report'}).click()]);
     assert.equal(JSON.parse(await fs.readFile(await imported.path(),'utf8')).inputKind,'imported');
     await page.locator('#file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{')});
     assert.equal(await page.locator('#export').isDisabled(),true);
     await page.getByRole('button',{name:'Analyze evidence'}).click();
     await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Invalid JSON'));
     assert.equal(await page.locator('#result').isVisible(),false);
     await page.getByRole('button',{name:'Clear all'}).click();assert.equal(await page.locator('#file').evaluate(e=>e.files.length),0);
     assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
     console.log('PASS '+engine+' '+viewport.width+'px: sample, report and input download, import, invalid JSON, clear, responsive layout, zero external requests/page errors');
     await page.close();
   }
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1});
