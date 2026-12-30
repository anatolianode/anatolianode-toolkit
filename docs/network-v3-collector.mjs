import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {capture,archiveRows} from './network-v3-core.mjs';
const path='data/network-v3-daily.json';
try{
 const x=await capture();let records=[];
 try{records=archiveRows(JSON.parse(await readFile(path,'utf8')))}catch(e){if(e.code!=='ENOENT')throw e}
 const rows=archiveRows([x,...records.filter(r=>r.observed.slice(0,10)!==x.observed.slice(0,10))]).slice(0,90);
 await mkdir('data',{recursive:true});const tmp=path+'.'+process.pid+'.tmp';await writeFile(tmp,JSON.stringify(rows,null,2)+'\n',{flag:'wx',mode:0o644});await rename(tmp,path);console.log('Captured network snapshot:',x.observed,x.round,x.ranked.length);
}catch(e){console.error('No snapshot saved:',e.message);process.exitCode=1}
