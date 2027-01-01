#!/usr/bin/env node
import {readFile,stat} from 'node:fs/promises';
import {auditRewardReplay,rewardSample,parseReplay,MAX_BYTES} from './docs/reward-replay.mjs';
try{
 const args=process.argv.slice(2);if(args.length!==1)throw Error('Usage: node reward-replay.mjs evidence.json | --sample');
 const synthetic=args[0]==='--sample';
 let input;
 if(synthetic)input=rewardSample();
 else{const meta=await stat(args[0]);if(!meta.isFile()||meta.size>MAX_BYTES)throw Error('Select a regular JSON file up to 5 MiB');input=parseReplay(await readFile(args[0],'utf8'))}
 const report=auditRewardReplay(input);
 console.log(JSON.stringify({...report,inputKind:synthetic?'synthetic':'imported'},null,2));
 process.exitCode=report.totalShortfall!=='0'||report.coverageBps===null||report.intervals.some(i=>i.coverageBps===null)?2:0;
}catch(e){console.error('Reward replay could not run: '+e.message);process.exitCode=1}
