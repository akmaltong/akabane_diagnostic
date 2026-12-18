"""Daily database backup for Akabane.

Reads every table (and the chat files) with the service key and writes them
to a folder. The workflow then encrypts the folder with BACKUP_PASSWORD, so
nothing readable ever leaves the runner. The log shows only row counts.
"""
import json, os, sys, urllib.request, urllib.parse

URL = os.environ.get("SUPABASE_URL", "https://ytalluctuccinghqaotw.supabase.co").rstrip("/")
KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
OUT = sys.argv[1] if len(sys.argv) > 1 else "backup"
TABLES = ["patients", "diagnostics", "messages", "therapy_sessions", "payments",
          "appointments", "treatment_points", "calendar_events", "app_admins",
          "patient_checkins", "booking_requests", "push_subscriptions", "reminder_log",
          "app_settings", "app_secrets"]
# Tables from shared/client-cabinet.sql: skipped (not failed) until that file is run.
OPTIONAL = {"patient_checkins", "booking_requests", "push_subscriptions", "reminder_log",
            "app_settings", "app_secrets"}
BUCKET = "chat-files"

if not KEY:
    sys.exit("SUPABASE_SERVICE_KEY is missing")

def headers(extra=None):
    h = {"apikey": KEY}
    if KEY.startswith("eyJ"):
        h["Authorization"] = "Bearer " + KEY
    h.update(extra or {})
    return h

def get(path, extra=None):
    req = urllib.request.Request(URL + path, headers=headers(extra))
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()

def post_json(path, body):
    req = urllib.request.Request(URL + path, data=json.dumps(body).encode(),
                                 headers=headers({"Content-Type": "application/json"}), method="POST")
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())

os.makedirs(os.path.join(OUT, "tables"), exist_ok=True)
summary, failed = {}, []
for t in TABLES:
    rows, start, step = [], 0, 1000
    try:
        while True:
            chunk = json.loads(get(f"/rest/v1/{t}?select=*", {"Range-Unit": "items", "Range": f"{start}-{start+step-1}"}))
            rows += chunk
            if len(chunk) < step:
                break
            start += step
    except Exception as e:
        if t in OPTIONAL and getattr(e, "code", None) in (404, 400):
            print(f"{t}: not created yet, skipped")
            continue
        failed.append(t)
        print(f"{t}: FAILED ({type(e).__name__})")
        continue
    with open(os.path.join(OUT, "tables", t + ".json"), "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False)
    summary[t] = len(rows)
    print(f"{t}: {len(rows)} rows")

# Chat files: walk the bucket and download every object.
files, size = 0, 0
def walk(prefix):
    global files, size
    offset = 0
    while True:
        items = post_json(f"/storage/v1/object/list/{BUCKET}",
                          {"prefix": prefix, "limit": 1000, "offset": offset,
                           "sortBy": {"column": "name", "order": "asc"}})
        for it in items:
            name = (prefix + "/" if prefix else "") + it["name"]
            if it.get("id") is None:          # a folder
                walk(name)
                continue
            data = get(f"/storage/v1/object/{BUCKET}/" + urllib.parse.quote(name))
            dest = os.path.join(OUT, "files", name)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(dest, "wb") as f:
                f.write(data)
            files += 1
            size += len(data)
        if len(items) < 1000:
            break
        offset += 1000
try:
    walk("")
    print(f"chat files: {files} files, {size/1e6:.1f} MB")
except Exception as e:
    failed.append("chat-files")
    print(f"chat files: FAILED ({type(e).__name__})")

summary["chat_files"] = files
with open(os.path.join(OUT, "summary.json"), "w") as f:
    json.dump(summary, f)
if failed:
    sys.exit("Backup incomplete: " + ", ".join(failed))
