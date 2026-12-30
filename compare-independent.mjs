#!/usr/bin/env node
/** Offline comparison of evidence collected separately by node operators. */
import {readFile,stat} from 'node:fs/promises';
import {status,CHAIN,GENESIS,uint} from './docs/intelligence-core.mjs';
import {pathToFileURL} from 'node:url';
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function compareEvidence(a,b){
  for(const e of [a,b]){
    if(e?.format!=='anatolianode-finality-evidence-v1'||typeof e.operator!=='string'||!e.operator.trim()||e.operator.length>128||!Number.isFinite(Date.parse(e.observed)))throw Error('Invalid evidence metadata');
    const s=status(e.status), block=e.block?.block?.block_identifier;
    if(!uint(block?.index)||block.index<1||block.index>s.finalized||!hash(block.hash))throw Error('Block not proven finalized by supplied status');
  }
  if(a.operator.trim().toLowerCase()===b.operator.trim().toLowerCase())throw Error('Distinct declared operators required');
  const x=a.block.block.block_identifier,y=b.block.block.block_identifier;
  if(x.index!==y.index)throw Error('Supply the same finalized block height');
  return {chain:CHAIN,genesis:GENESIS,height:x.index,operators:[a.operator,b.operator],hashes:[x.hash,y.hash],result:x.hash===y.hash?'MATCH_UNVERIFIED':'REVIEW',note:'Operator identity, source independence and authenticity are not established by these files.'};
}
async function load(path){if((await stat(path)).size>5_000_000)throw Error('Evidence too large');return JSON.parse(await readFile(path,'utf8'))}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{if(process.argv.length!==4)throw Error('Usage: node compare-independent.mjs source-a.json source-b.json');const r=compareEvidence(await load(process.argv[2]),await load(process.argv[3]));console.log(JSON.stringify(r,null,2));if(r.result==='REVIEW')process.exitCode=1}catch(e){console.error(e.message);process.exitCode=2}
}
