#!/usr/bin/env node
/** Offline only. Input: two JSON files already exported by an operator. */
import {readFile,stat} from 'node:fs/promises';
import {makeFinalityEvidence} from './docs/evidence-core.mjs';
async function load(path){if((await stat(path)).size>5_000_000)throw Error('Input too large');return JSON.parse(await readFile(path,'utf8'))}
try{if(process.argv.length!==5)throw Error('Usage: node make-finality-evidence.mjs PUBLIC_OPERATOR_NAME status.json block.json');console.log(JSON.stringify(makeFinalityEvidence(process.argv[2],await load(process.argv[3]),await load(process.argv[4])),null,2))}catch(e){console.error(e.message);process.exitCode=2}
