// Run with installed Playwright and Chromium: node tests/browser-consensus.cjs
const playwright=require('playwright');
const engine=process.env.BROWSER_ENGINE||'chromium';
if(!['chromium','webkit'].includes(engine))throw Error('Unsupported browser engine');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const root=path.resolve(__dirname,'../docs');
 const server=http.createServer(async(req,res)=>{
   try{
     const p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
     if(!p.startsWith(root+path.sep)){res.writeHead(403).end();return}
     const body=await fs.readFile(p),ext=path.extname(p);
     res.setHeader('Content-Type',ext==='.html'?'text/html':ext==='.css'?'text/css':'text/javascript');res.end(body);
   }catch{res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
   browser=await playwright[engine].launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
   const {sampleEvidence}=await import('../docs/consensus-audit.mjs');
   for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
     const page=await browser.newPage({viewport,acceptDownloads:true});
     const errors=[],external=[];
     page.on('pageerror',e=>errors.push(e.message));
     await page.route('**/*',async route=>{
       if(!route.request().url().startsWith(base+'/')){external.push(route.request().url());return route.abort()}
       return route.continue();
     });
     await page.goto(base+'/consensus-audit.html');
     await page.getByRole('button',{name:'Load synthetic example'}).click();
     assert.equal(await page.locator('#result').textContent(),'REVIEW');
     assert.equal(await page.locator('#checkpoints tr').count(),3);
     assert.match(await page.locator('#status').textContent(),/Synthetic example/);
     const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export report JSON'}).click()]);
     const downloaded=JSON.parse(await fs.readFile(await download.path(),'utf8'));
     assert.equal(downloaded.inputKind,'synthetic');assert.equal(downloaded.counts.conflicting,1);
     await page.getByRole('button',{name:'Clear all'}).click();
     assert.equal(await page.locator('#results').isVisible(),false);assert.equal(await page.locator('#checkpoints tr').count(),0);assert.equal(await page.locator('#export').isDisabled(),true);
     const fixture=sampleEvidence().slice(0,2);
     await page.locator('#files').setInputFiles([{name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture[0]))},{name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([fixture[1]]))}]);
     await page.getByRole('button',{name:'Analyze selected files'}).click();
     await page.waitForFunction(()=>document.querySelector('#result').textContent==='MATCH UNVERIFIED');
     assert.equal(await page.locator('#checkpoints tr').count(),1);
     const [imported]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export report JSON'}).click()]);
     assert.equal(JSON.parse(await fs.readFile(await imported.path(),'utf8')).inputKind,'imported');
     await page.locator('#files').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{')});
     assert.equal(await page.locator('#export').isDisabled(),true);
     await page.getByRole('button',{name:'Analyze selected files'}).click();
     await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('not valid JSON'));
     assert.equal(await page.locator('#results').isVisible(),false);
     await page.getByRole('button',{name:'Load synthetic example'}).click();
     assert.equal(await page.locator('#files').evaluate(e=>e.files.length),0);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Page must not overflow viewport');
     assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
     if(process.env.CONSENSUS_SCREENSHOTS)await page.screenshot({path:path.join(process.env.CONSENSUS_SCREENSHOTS,'consensus-'+engine+'-'+viewport.width+'.png'),fullPage:true});
     await page.close();
     console.log('PASS '+engine+' '+viewport.width+'px: sample, export, clear, import, invalid JSON, no external requests, no page errors, responsive layout');
   }
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1});
