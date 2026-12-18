"""Session reminders for clients who turned them on in their cabinet.

Runs every hour from .github/workflows/send-reminders.yml with the service key.
1. Makes sure the push keys exist (the public one goes to app_settings so the
   cabinet can subscribe; the private one stays in app_secrets, readable only
   with the service key). This happens even while reminders are off.
2. Sends nothing unless reminders are turned on in the CRM
   (Сегодня → Запись и напоминания). Each reminder goes once: reminder_log.
The log prints only counts, never names, phones or keys.
"""
import base64, datetime as dt, json, os, sys, urllib.error, urllib.parse, urllib.request

URL = os.environ.get("SUPABASE_URL", "https://ytalluctuccinghqaotw.supabase.co").rstrip("/")
KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
TZ = dt.timezone(dt.timedelta(hours=5))  # Asia/Dushanbe, no daylight saving
CONTACT = "mailto:noreply@akmaltong.github.io"
DRY = "--dry-run" in sys.argv

if not KEY:
    sys.exit("SUPABASE_SERVICE_KEY is missing")


def headers(extra=None):
    h = {"apikey": KEY, "Content-Type": "application/json"}
    if KEY.startswith("eyJ"):
        h["Authorization"] = "Bearer " + KEY
    h.update(extra or {})
    return h


def call(method, path, body=None, extra=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(URL + path, data=data, headers=headers(extra), method=method)
    with urllib.request.urlopen(req, timeout=60) as r:
        raw = r.read()
        return json.loads(raw) if raw else None


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def b64d(s):
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


# --- tables exist? (shared/client-cabinet.sql run) ---
try:
    settings = {r["key"]: (r.get("value") or {}) for r in call("GET", "/rest/v1/app_settings?select=key,value")}
except urllib.error.HTTPError as e:
    if e.code in (400, 404):
        print("Cabinet tables are not created yet (run shared/client-cabinet.sql). Nothing to do.")
        sys.exit(0)
    raise

# --- 1. push keys ---
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization
from py_vapid import Vapid

sec = call("GET", "/rest/v1/app_secrets?select=value&key=eq.vapid_private")
push = settings.get("push") or {}
if sec and sec[0].get("value"):
    raw_priv = b64d(sec[0]["value"])
    pk = ec.derive_private_key(int.from_bytes(raw_priv, "big"), ec.SECP256R1())
else:
    pk = ec.generate_private_key(ec.SECP256R1())
    raw_priv = pk.private_numbers().private_value.to_bytes(32, "big")
    call("POST", "/rest/v1/app_secrets", {"key": "vapid_private", "value": b64u(raw_priv)},
         {"Prefer": "resolution=merge-duplicates,return=minimal"})
    print("Created new push keys")
pub = b64u(pk.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint))
if push.get("public_key") != pub:
    push["public_key"] = pub
    call("POST", "/rest/v1/app_settings", {"key": "push", "value": push},
         {"Prefer": "resolution=merge-duplicates,return=minimal"})
    print("Published the public push key for the cabinet")

# --- 2. reminders ---
rem = settings.get("reminders") or {}
if not rem.get("enabled"):
    print("Reminders are turned off in the CRM. Nothing sent.")
    sys.exit(0)

from pywebpush import webpush, WebPushException

vapid = Vapid.from_raw(b64u(raw_priv).encode())
now = dt.datetime.now(dt.timezone.utc)
hours_before = int(rem.get("hours_before") or 0)
day_before = bool(rem.get("day_before", True))
until = (now + dt.timedelta(hours=26)).isoformat()
appts = call("GET", "/rest/v1/appointments?select=id,patient_id,start_at,status"
             f"&status=eq.planned&start_at=gt.{urllib.parse.quote(now.isoformat())}&start_at=lt.{urllib.parse.quote(until)}")
if not appts:
    print("No upcoming sessions in the next day.")
    sys.exit(0)

ids = ",".join(a["id"] for a in appts)
sent_log = {(r["appointment_id"], r["kind"]) for r in call("GET", f"/rest/v1/reminder_log?select=appointment_id,kind&appointment_id=in.({ids})")}
pids = ",".join(sorted({a["patient_id"] for a in appts}))
subs = {}
for s in call("GET", f"/rest/v1/push_subscriptions?select=id,patient_id,endpoint,p256dh,auth&patient_id=in.({pids})"):
    subs.setdefault(s["patient_id"], []).append(s)

local_hour = now.astimezone(TZ).hour
sent = skipped = removed = 0
for a in appts:
    start = dt.datetime.fromisoformat(a["start_at"].replace("Z", "+00:00"))
    left = (start - now).total_seconds() / 3600
    kinds = []
    if hours_before and left <= hours_before:
        kinds.append("hours")
    elif day_before and left <= 24 and left > hours_before + 1 and 8 <= local_hour < 22:
        kinds.append("day")
    for kind in kinds:
        if (a["id"], kind) in sent_log:
            continue
        lst = subs.get(a["patient_id"], [])
        if not lst:
            skipped += 1
            continue
        loc = start.astimezone(TZ)
        when = loc.strftime("%H:%M")
        same_day = loc.date() == now.astimezone(TZ).date()
        body = (f"Сегодня в {when} у вас сеанс." if same_day else f"Завтра в {when} у вас сеанс.") + \
               " Если нужно перенести, напишите в кабинете."
        payload = json.dumps({"title": "Напоминание о сеансе", "body": body, "tag": "appt-" + a["id"]}, ensure_ascii=False)
        ok = False
        for s in lst:
            if DRY:
                ok = True
                continue
            try:
                webpush({"endpoint": s["endpoint"], "keys": {"p256dh": s["p256dh"], "auth": s["auth"]}},
                        payload, vapid_private_key=vapid, vapid_claims={"sub": CONTACT}, ttl=3600)
                ok = True
            except WebPushException as e:
                code = getattr(e.response, "status_code", None)
                if code in (404, 410):
                    call("DELETE", f"/rest/v1/push_subscriptions?id=eq.{s['id']}")
                    removed += 1
                else:
                    print(f"push failed with status {code}")
        if ok and not DRY:
            call("POST", "/rest/v1/reminder_log", {"appointment_id": a["id"], "kind": kind},
                 {"Prefer": "resolution=ignore-duplicates,return=minimal"})
        sent += ok

print(f"Reminders sent: {sent}, without subscription: {skipped}, old subscriptions removed: {removed}" + (" (dry run)" if DRY else ""))
