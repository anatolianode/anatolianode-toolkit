#!/usr/bin/env node
/** Offline comparison of evidence collected separately by node operators. */
import {readFile,stat} from 'node:fs/promises';
import {compareEvidence} from './docs/evidence-core.mjs';
import {pathToFileURL} from 'node:url';
export {compareEvidence};
async function load(path){if((await stat(path)).size>5_000_000)throw Error('Evidence too large');return JSON.parse(await readFile(path,'utf8'))}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{if(process.argv.length!==4)throw Error('Usage: node compare-independent.mjs source-a.json source-b.json');const r=compareEvidence(await load(process.argv[2]),await load(process.argv[3]));console.log(JSON.stringify(r,null,2));if(r.result==='REVIEW')process.exitCode=1}catch(e){console.error(e.message);process.exitCode=2}
}
