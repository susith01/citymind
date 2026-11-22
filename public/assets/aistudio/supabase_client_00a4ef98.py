import os
from supabase import create_client

_client = None

def get_supabase():
    """Create one Supabase client and reuse it during this app process."""
    global _client
    if _client is None:
        url = os.getenv("SUPABASE_URL")
        key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        if not url or not key:
            raise RuntimeError(
                "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env file."
            )
        _client = create_client(url, key)
    return _client
