"""Put a decrypted backup back into the database.

Usage (on a computer, after decrypting and unpacking the backup):
  SUPABASE_SERVICE_KEY=... python scripts/restore_db.py backup            # shows what it would do
  SUPABASE_SERVICE_KEY=... python scripts/restore_db.py backup --apply    # writes it

Rows are upserted by their id, so rows that are already there are updated
and nothing is deleted. Chat files are uploaded again with upsert.
"""
import json, os, sys, urllib.request, urllib.parse, mimetypes

URL = os.environ.get("SUPABASE_URL", "https://ytalluctuccinghqaotw.supabase.co").rstrip("/")
KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
SRC = sys.argv[1] if len(sys.argv) > 1 else "backup"
APPLY = "--apply" in sys.argv
ORDER = ["patients", "diagnostics", "messages", "therapy_sessions", "payments",
         "appointments", "treatment_points", "calendar_events", "app_admins",
         "patient_checkins", "booking_requests", "push_subscriptions", "reminder_log",
         "app_settings", "app_secrets"]
if not KEY:
    sys.exit("SUPABASE_SERVICE_KEY is missing")

def headers(extra):
    h = {"apikey": KEY}
    if KEY.startswith("eyJ"):
        h["Authorization"] = "Bearer " + KEY
    h.update(extra)
    return h

for t in ORDER:
    p = os.path.join(SRC, "tables", t + ".json")
    if not os.path.exists(p):
        continue
    rows = json.load(open(p, encoding="utf-8"))
    print(f"{t}: {len(rows)} rows" + ("" if APPLY else " (dry run)"))
    if not APPLY or not rows:
        continue
    for i in range(0, len(rows), 500):
        req = urllib.request.Request(URL + f"/rest/v1/{t}", data=json.dumps(rows[i:i+500]).encode(),
              headers=headers({"Content-Type": "application/json",
                               "Prefer": "resolution=merge-duplicates,return=minimal"}), method="POST")
        urllib.request.urlopen(req, timeout=120).read()

root = os.path.join(SRC, "files")
n = 0
for d, _, fs in os.walk(root):
    for fn in fs:
        full = os.path.join(d, fn)
        name = os.path.relpath(full, root).replace(os.sep, "/")
        n += 1
        if not APPLY:
            continue
        ctype = mimetypes.guess_type(fn)[0] or "application/octet-stream"
        req = urllib.request.Request(URL + "/storage/v1/object/chat-files/" + urllib.parse.quote(name),
              data=open(full, "rb").read(), headers=headers({"Content-Type": ctype, "x-upsert": "true"}), method="POST")
        urllib.request.urlopen(req, timeout=120).read()
print(f"chat files: {n}" + ("" if APPLY else " (dry run)"))
