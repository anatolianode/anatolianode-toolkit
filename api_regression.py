#!/usr/bin/env python3
"""AnatoliaNode: read-only IceRoot testnet API regression checks.

Default is an offline self-test with synthetic data. --live makes seven
sequential, bounded requests to the local relay only. Python 3 standard library.
No writes, wallet operations, signing, configuration changes or service restarts.
Observations from Heartwood v0.2.2-testnet.1, 2026-12-29.
Specification: https://github.com/iceroot-network/heartwood-core/blob/prod/docs/spec/api.md
"""
import argparse
import json
import urllib.error
import urllib.request

BASE = 'http://127.0.0.1:17669/api'
NET = {'blockchain': 'iceroot', 'network': 'testnet'}
NAME = 'anatolianode'
UNKNOWN_NAME = 'zzqvtestabc'

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def request(path, body):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    req = urllib.request.Request(BASE + path, json.dumps(body).encode(),
                                 {'Content-Type': 'application/json'}, method='POST')
    try:
        response = opener.open(req, timeout=10)
    except urllib.error.HTTPError as exc:
        response = exc
    with response:
        raw = response.read(2_000_001)
        if len(raw) > 2_000_000:
            raise ValueError('response limit exceeded')
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError('expected JSON object')
        return response.code, data

def body(name=None, network=None):
    result = {'network_identifier': dict(NET if network is None else network)}
    if name is not None:
        result['validator_identifier'] = {'name': name}
    return result

def run(call):
    results = []
    def check(label, rule):
        try:
            ok, detail = rule()
            results.append({'check': label, 'result': 'PASS' if ok else 'REVIEW', 'detail': detail})
        except Exception as exc:
            results.append({'check': label, 'result': 'REVIEW', 'detail': type(exc).__name__})
    def error(path, b, status, code, message):
        actual, data = call(path, b)
        return (actual == status and data.get('code') == code and data.get('message') == message
                and data.get('retriable') is False,
                {'http': actual, 'code': data.get('code'), 'message': data.get('message'),
                 'retriable': data.get('retriable')})
    state = {}
    def status(key):
        http, d = call('/network/status', body())
        m, s = d['metadata'], d['sync_status']
        h = d['current_block_identifier']['index']
        f = m['finalized_height']
        state[key] = (m['round'], m['seats'], h)
        good = (http == 200 and m['chain_id'] == 17668 and h == s['current_index']
                and type(h) is int and type(f) is int and 0 <= f <= h)
        # target can be lower than current; it is a peer estimate.
        if s['synced'] is True and s.get('target_index') is not None:
            good = good and h >= s['target_index']
        return good, {'round': m['round'], 'height': h, 'finalized': f,
                      'target': s.get('target_index'), 'synced': s['synced'],
                      'release': m.get('release')}
    def ranking():
        http, d = call('/validator', body(NAME))
        v, r = d['validator'], d['validator']['ranking']
        state['ranking'] = (r['round'], r.get('within_cutoff', r['seated']))
        good = (http == 200 and v['name'] == NAME and type(r['rank']) is int
                and r['rank'] > 0 and type(r['voters']) is int and r['voters'] >= 0
                and type(r['seated']) is bool)
        return good, {'round': r['round'], 'rank': r['rank'], 'voters': r['voters'],
                      'seated': r['seated']}
    def roster():
        http, d = call('/round/validators', body())
        names = [v['name'] for v in d['validators']]
        state['roster'] = (d['round'], len(names), NAME in names)
        return http == 200 and len(names) > 0 and len(set(names)) == len(names), {
            'round': d['round'], 'count': len(names), 'unique': len(set(names)), 'seated': NAME in names}
    check('Network status before', lambda: status('before'))
    check('Validator ranking', ranking)
    check('Unique active roster', roster)
    check('Reject wrong network', lambda: error('/network/status', body(network={
        'blockchain': 'iceroot', 'network': 'invalid-network'}), 400, 1001, 'network_mismatch'))
    check('Reject malformed validator name', lambda: error('/validator', body('!'), 400, 1000, 'invalid_request'))
    check('Unknown validator', lambda: error('/validator', body(UNKNOWN_NAME), 404, 2002, 'validator_not_found'))
    check('Network status after', lambda: status('after'))
    if all(k in state for k in ('before', 'after', 'ranking', 'roster')):
        before, after, rank, roster_data = (state[k] for k in ('before','after','ranking','roster'))
        if before[0] == after[0] == rank[0] == roster_data[0]:
            # Ranking cutoff and actual roster membership are intentionally distinct.
            check('Same-round roster consistency', lambda: (
                before[1] == after[1] == roster_data[1],
                {'round': rank[0], 'seats': before[1], 'roster': roster_data[1],
                 'ranking_within_cutoff': rank[1], 'roster_seated': roster_data[2]}))
        else:
            results.append({'check': 'Same-round roster consistency', 'result': 'SKIP',
                            'detail': 'Round changed; compare another snapshot.'})
    else:
        results.append({'check': 'Same-round roster consistency', 'result': 'SKIP', 'detail': 'Incomplete data.'})
    return results

def synthetic(path, b):
    def err(http, code, message):
        return http, {'code': code, 'message': message, 'retriable': False}
    if b['network_identifier'] != NET:
        return err(400, 1001, 'network_mismatch')
    if path == '/network/status':
        return 200, {'current_block_identifier': {'index': 197065},
                     'sync_status': {'current_index': 197065, 'target_index': 197057, 'synced': True},
                     'metadata': {'chain_id': 17668, 'round': 3754, 'seats': 53,
                                  'finalized_height': 196992, 'release': 'v0.2.2-testnet.1'}}
    if path == '/validator':
        name = b['validator_identifier']['name']
        if name == '!': return err(400, 1000, 'invalid_request')
        if name != NAME: return err(404, 2002, 'validator_not_found')
        return 200, {'validator': {'name': NAME, 'ranking': {
            'round': 3754, 'rank': 87, 'voters': 2, 'seated': False}}}
    if path == '/round/validators':
        return 200, {'round': 3754, 'validators': [{'name': 'fixture' + str(i)} for i in range(53)]}
    raise ValueError('Unexpected synthetic route')

def self_test():
    good = run(synthetic)
    assert len(good) == 8 and all(r['result'] == 'PASS' for r in good), good
    def duplicate(path, b):
        status, data = synthetic(path, b)
        if path == '/round/validators':
            data['validators'][1] = data['validators'][0]
        return status, data
    assert any(r['check'] == 'Unique active roster' and r['result'] == 'REVIEW' for r in run(duplicate))
    def wrong_error(path, b):
        status, data = synthetic(path, b)
        if b['network_identifier'] != NET:
            return 200, {}
        return status, data
    assert any(r['check'] == 'Reject wrong network' and r['result'] == 'REVIEW' for r in run(wrong_error))
    return good

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--live', action='store_true', help='Run once against local relay; otherwise offline self-test')
    args = p.parse_args()
    results = run(request) if args.live else self_test()
    print(json.dumps({'mode': 'LOCAL_LIVE' if args.live else 'SYNTHETIC_OFFLINE',
                      'results': results,
                      'note': 'REVIEW is not proof of a bug; check release, timing and specification.'}, indent=2))
    raise SystemExit(1 if any(r['result'] == 'REVIEW' for r in results) else 0)
