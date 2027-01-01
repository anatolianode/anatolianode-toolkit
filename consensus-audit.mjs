#!/usr/bin/env node
import {readFile,stat} from 'node:fs/promises';
import {auditEvidence,parseEvidenceTexts,sampleEvidence,MAX_FILES,MAX_FILE_BYTES,MAX_TOTAL_BYTES} from './docs/consensus-audit.mjs';
try{
 const paths=process.argv.slice(2);
 let records;const isSample=paths.length===1&&paths[0]==='--sample';
 if(isSample)records=sampleEvidence();
 else{
   if(!paths.length||paths.length>MAX_FILES)throw Error('Usage: node consensus-audit.mjs evidence-a.json evidence-b.json ... (or --sample)');
   const texts=[];let bytes=0;
   for(const path of paths){
     const s=await stat(path);bytes+=s.size;
     if(!s.isFile()||s.size>MAX_FILE_BYTES||bytes>MAX_TOTAL_BYTES)throw Error('Only bounded regular JSON files are allowed');
     texts.push(await readFile(path,'utf8'));
   }
   records=parseEvidenceTexts(texts);
 }
 const report=auditEvidence(records);
 process.stdout.write(JSON.stringify({...report,inputKind:isSample?'synthetic':'imported'},null,2)+'\n');
 process.exitCode=report.result==='MATCH_UNVERIFIED'?0:2;
}catch(e){console.error('Audit could not run: '+e.message);process.exitCode=1}
