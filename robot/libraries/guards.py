"""The suite's safety guards — the same rules as the Playwright suite (e2e/prod-guard.ts, e2e/global.setup.ts).

Robot creates and deletes data, so it runs only against the dev Supabase project, with the dedicated e2e user,
through a local `next dev`. Anything that can't be recognised as that is refused before a browser opens.
"""

import os
import re
from pathlib import Path

# The production Supabase project's ref (not a secret — the host of its public URL). The unit tests check it
# matches PROD_SUPABASE_REF in e2e/prod-guard.ts, so the two suites can never disagree.
PROD_SUPABASE_REF = "yourprodprojectref00"

PROJECT_URL = re.compile(r"^https://([a-z0-9]{20})\.supabase\.co/?$")
LOCAL_BASE_URL = re.compile(r"^http://(localhost|127\.0\.0\.1)(:\d+)?$")
REQUIRED = ("E2E_EMAIL", "E2E_PASSWORD", "E2E_TOTP_SECRET")

KOD_DIR = Path(__file__).resolve().parents[2]


class UnsafeRun(Exception):
    """The run would touch something it must not; the message says what to fix."""

    ROBOT_SUPPRESS_NAME = True


def load_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def check_supabase_url(url: str | None) -> None:
    if not url:
        raise UnsafeRun("NEXT_PUBLIC_SUPABASE_URL is not set in .env.local — the suite needs the dev project's URL.")
    match = PROJECT_URL.match(url)
    if not match:
        raise UnsafeRun("NEXT_PUBLIC_SUPABASE_URL is not a https://<ref>.supabase.co project URL — refusing to run.")
    if match.group(1) == PROD_SUPABASE_REF:
        raise UnsafeRun("NEXT_PUBLIC_SUPABASE_URL points at the PRODUCTION project — the suite never touches prod.")


def check_base_url(base_url: str) -> None:
    if not LOCAL_BASE_URL.match(base_url):
        raise UnsafeRun(f"BASE_URL must be a local next dev (http://localhost:<port>), not {base_url!r}.")


def check_e2e_user(env: dict[str, str]) -> None:
    missing = [name for name in REQUIRED if not env.get(name)]
    if missing:
        raise UnsafeRun(f"Missing in .env.local: {', '.join(missing)} (the dedicated e2e user, see .env.example).")
    owner = env.get("OWNER_EMAIL", "")
    if owner and env["E2E_EMAIL"].strip().lower() == owner.strip().lower():
        raise UnsafeRun("E2E_EMAIL is the owner's account — the suite runs only as the dedicated e2e user.")


class guards:  # noqa: N801 — the name Robot imports
    ROBOT_LIBRARY_SCOPE = "GLOBAL"

    def check_the_run_is_safe(self, base_url: str) -> None:
        """Loads kod/.env.local into the environment (secrets stay there — keywords read them as %{NAME}) and
        refuses prod, a non-local app, a missing e2e user or the owner's account."""
        env_file = KOD_DIR / ".env.local"
        if not env_file.exists():
            raise UnsafeRun(f"{env_file} is missing — copy .env.example and point it at the dev project.")
        env = load_env_file(env_file)
        check_supabase_url(env.get("NEXT_PUBLIC_SUPABASE_URL"))
        check_base_url(base_url)
        check_e2e_user(env)
        # The publishable key is public by design (it ships to every browser); the security suite needs it to query
        # the data API directly, the way the app's own browser client does.
        for name in (*REQUIRED, "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"):
            os.environ[name] = env.get(name, "")
