"""Unit tests for the suite's own Python: TOTP against RFC 6238, and the guards. Run: npm run test:robot:unit"""

import re
import unittest
from pathlib import Path

from guards import (
    KOD_DIR,
    PROD_SUPABASE_REF,
    UnsafeRun,
    check_base_url,
    check_e2e_user,
    check_supabase_url,
)
from money import accessible_name_pattern, normalise_money, should_match_money
from totp import base32_decode, seconds_left_in_window, totp

# RFC 6238 Appendix B, SHA-1 seed "12345678901234567890" — 8-digit reference codes; a 6-digit code is their last six.
RFC_SEED = b"12345678901234567890"
RFC_VECTORS = [
    (59, "94287082"),
    (1111111109, "07081804"),
    (1111111111, "14050471"),
    (1234567890, "89005924"),
    (2000000000, "69279037"),
    (20000000000, "65353130"),
]


class TotpTest(unittest.TestCase):
    def test_rfc_6238_vectors(self):
        for seconds, expected in RFC_VECTORS:
            self.assertEqual(totp(RFC_SEED, seconds, digits=8), expected, seconds)
            self.assertEqual(totp(RFC_SEED, seconds), expected[-6:], seconds)

    def test_base32_like_authenticator_apps(self):
        self.assertEqual(base32_decode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"), RFC_SEED)
        self.assertEqual(base32_decode("gezd gnbv gy3t qojq gezd gnbv gy3t qojq"), RFC_SEED)

    def test_seconds_left(self):
        self.assertEqual(seconds_left_in_window(0), 30)
        self.assertEqual(seconds_left_in_window(29), 1)
        self.assertEqual(seconds_left_in_window(31.5), 28.5)


class GuardsTest(unittest.TestCase):
    def test_prod_ref_matches_the_playwright_guard(self):
        source = (KOD_DIR / "e2e" / "prod-guard.ts").read_text(encoding="utf-8")
        match = re.search(r'PROD_SUPABASE_REF = "([a-z0-9]+)"', source)
        self.assertIsNotNone(match)
        self.assertEqual(match.group(1), PROD_SUPABASE_REF)

    def test_supabase_url(self):
        check_supabase_url("https://yourdevprojectref000.supabase.co")
        for bad in (None, "", "http://yourdevprojectref000.supabase.co", "https://example.com",
                    f"https://{PROD_SUPABASE_REF}.supabase.co", f"https://{PROD_SUPABASE_REF}.supabase.co/rest/v1/"):
            with self.assertRaises(UnsafeRun, msg=bad):
                check_supabase_url(bad)

    def test_base_url_is_local_only(self):
        check_base_url("http://localhost:3000")
        check_base_url("http://127.0.0.1:3100")
        for bad in ("https://example.vercel.app", "http://localhost.evil.com", "http://192.168.1.5:3000"):
            with self.assertRaises(UnsafeRun, msg=bad):
                check_base_url(bad)

    def test_e2e_user(self):
        ok = {"E2E_EMAIL": "e2e@example.org", "E2E_PASSWORD": "x", "E2E_TOTP_SECRET": "y", "OWNER_EMAIL": "me@example.org"}
        check_e2e_user(ok)
        with self.assertRaises(UnsafeRun):
            check_e2e_user({**ok, "E2E_TOTP_SECRET": ""})
        with self.assertRaises(UnsafeRun):
            check_e2e_user({**ok, "E2E_EMAIL": "ME@example.org"})


class MoneyTest(unittest.TestCase):
    def test_normalise(self):
        self.assertEqual(normalise_money("−1 234,50 €"), "-1 234,50 €")
        self.assertEqual(normalise_money("+5,00 €"), "5,00 €")

    def test_pattern_matches_the_apps_formatting(self):
        pattern = accessible_name_pattern("Späť: RF Suma", "-1 234,50 €")[1:-1]
        self.assertRegex("Späť: RF Suma −1 234,50 €", pattern)
        self.assertRegex("Späť: RF Suma -1 234,50 €", pattern)
        self.assertNotRegex("Späť: RF Suma -1 234,5 €", pattern)

    def test_should_match_money(self):
        should_match_money("RF Kaviareň 29. 11. 2026 −12,50 €", "-12,50 €")
        with self.assertRaises(AssertionError):
            should_match_money("RF Kaviareň -12,50 €", "-2,50 €")


if __name__ == "__main__":
    unittest.main()
