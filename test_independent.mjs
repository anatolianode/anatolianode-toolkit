import test from 'node:test';
import assert from 'node:assert/strict';
import {compareEvidence} from './compare-independent.mjs';
import {CHAIN,GENESIS} from './docs/intelligence-core.mjs';
function fixture(operator, h=100, blockHash='a'.repeat(64)){
 return {format:'anatolianode-finality-evidence-v1',operator,observed:'2026-12-30T04:00:00Z',status:{metadata:{chain_id:CHAIN,finalized_height:100,round:5,seats:53},genesis_block_identifier:{hash:GENESIS},current_block_identifier:{index:110,hash:'c'.repeat(64)},sync_status:{current_index:110,synced:true}},block:{block:{block_identifier:{index:h,hash:blockHash}}}};
}
test('same finalized hash is an unverified match',()=>assert.equal(compareEvidence(fixture('a'),fixture('b')).result,'MATCH_UNVERIFIED'));
test('hash mismatch requires review',()=>assert.equal(compareEvidence(fixture('a'),fixture('b',100,'b'.repeat(64))).result,'REVIEW'));
test('different heights refused',()=>assert.throws(()=>compareEvidence(fixture('a'),fixture('b',99))));
test('unfinalized block refused',()=>assert.throws(()=>compareEvidence(fixture('a',101),fixture('b',101))));
test('same declared operator refused',()=>assert.throws(()=>compareEvidence(fixture('a'),fixture(' A '))));
test('wrong chain refused',()=>{const b=fixture('b');b.status.metadata.chain_id=0;assert.throws(()=>compareEvidence(fixture('a'),b))});
