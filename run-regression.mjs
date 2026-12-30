#!/usr/bin/env node
import {regression} from './docs/intelligence-core.mjs';
const checks=await regression();
console.log(JSON.stringify({observed:new Date().toISOString(),network:'iceroot/testnet',checks},null,2));
if(checks.some(c=>c.state!=='PASS'))process.exitCode=1;
