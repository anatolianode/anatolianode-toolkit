import unittest
from validator_status import collect, parse_roster, parse_validator

NAME="anatolianode"
def fake(seat=False, cutoff=False, synced=True, chain=17668):
    def request(path, extra=None):
        if path == "/network/status":
            return {"metadata":{"chain_id":chain},"sync_status":{"synced":synced,"current_index":196331,"target_index":196331}}
        if path == "/validator":
            return {"validator":{"name":NAME,"status":"active","ranking":{"rank":53 if cutoff else 87,"round":3731,"within_cutoff":cutoff,"seated":cutoff,"voters":1,"vote_weight":"9997842187500000000"},"attestation":{"round":3731,"release":"v0.2.2-testnet.1"}}}
        rows = [{"name":"other","blocks_produced":0,"forging_position":1}]
        if seat:
            rows.append({"name":NAME,"blocks_produced":1,"forging_position":2})
        return {"round":3731,"validators":rows}
    return request

class StatusTests(unittest.TestCase):
    def run_case(self, **kw):
        return collect(NAME, fake(**kw), lambda role:"active")
    def test_standby(self):
        self.assertFalse(self.run_case()["seated_now"])
        self.assertEqual(self.run_case()["rank"],87)
    def test_cutoff_not_seat(self):
        x=self.run_case(cutoff=True)
        self.assertTrue(x["within_cutoff"])
        self.assertFalse(x["seated_now"])
    def test_current_seat(self):
        x=self.run_case(seat=True)
        self.assertTrue(x["seated_now"])
        self.assertEqual(x["blocks_produced_this_round"],1)
    def test_unsynced(self):
        self.assertIsNone(self.run_case(seat=True,synced=False)["seated_now"])
    def test_wrong_chain(self):
        x=self.run_case(chain=1)
        self.assertFalse(x["chain_verified"])
        self.assertIsNone(x["rank"])
    def test_missing_roster(self):
        req=fake()
        def bad(path,extra=None):
            if path=="/round/validators": raise OSError("down")
            return req(path,extra)
        x=collect(NAME,bad,lambda role: "active")
        self.assertIsNone(x["seated_now"])
        self.assertEqual(x["rank"],87)
        self.assertTrue(x["errors"])
    def test_duplicate_roster(self):
        with self.assertRaises(ValueError):
            parse_roster({"round":1,"validators":[{"name":NAME},{"name":NAME}]},NAME)
    def test_empty_roster(self):
        with self.assertRaises(ValueError):
            parse_roster({"round":1,"validators":[]},NAME)
    def test_wrong_identity(self):
        with self.assertRaises(ValueError):
            parse_validator({"validator":{"name":"other"}},NAME)
    def test_vote_precision(self):
        self.assertEqual(self.run_case()["vote_weight_base_units"],"9997842187500000000")
    def test_invalid_fields(self):
        x=parse_validator({"validator":{"name":NAME,"ranking":{"rank":True,"within_cutoff":"false","voters":-1,"vote_weight":1.1}}},NAME)
        for key in ("rank","within_cutoff","voters","vote_weight_base_units"):
            self.assertIsNone(x[key])
if __name__=="__main__":
    unittest.main()
