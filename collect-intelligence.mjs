#!/usr/bin/env node
/** One bounded public snapshot. For recurring capture, schedule externally. */
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {capture,validateHistory} from './docs/intelligence-core.mjs';
const name=process.argv[2]||'anatolianode',path=process.argv[3]||'data/intelligence-history.json';
try{
  const record=await capture(name);let archive=[];
  try{const raw=JSON.parse(await readFile(path,'utf8'));if(!Array.isArray(raw))throw Error('Invalid existing archive');archive=raw.map(validateHistory)}catch(e){if(e.code!=='ENOENT')throw e}
  archive=[record,...archive.filter(r=>!(r.name===record.name&&r.hash===record.hash))].sort((a,b)=>Date.parse(b.observed)-Date.parse(a.observed)).slice(0,5000);
  await mkdir(dirname(path),{recursive:true});
  const tmp=path+'.'+process.pid+'.tmp';await writeFile(tmp,JSON.stringify(archive,null,2)+'\n',{mode:0o644,flag:'wx'});await rename(tmp,path);
  console.log(JSON.stringify({status:'saved',name,round:record.round,height:record.height,count:archive.length}));
}catch(e){console.error('Capture not saved:',e.message);process.exitCode=1}
