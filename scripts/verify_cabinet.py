"""One-off check of the client cabinet against the real database.

Creates one test patient, exercises the cabinet functions with the public key
(as a client would), checks that existing cabinet links still open, then
deletes every test row. Prints only pass/fail lines and counts, no client data.
"""
import json, os, secrets, sys, time, urllib.request, urllib.error

URL = "https://ytalluctuccinghqaotw.supabase.co"
SKEY = os.environ["SUPABASE_SERVICE_KEY"]
AKEY = os.environ["ANON_KEY"]
results = []

def call(method, path, body=None, key=None, extra=None):
    key = key or SKEY
    h = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):
        h["Authorization"] = "Bearer " + key
    h.update(extra or {})
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(URL + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, None

def rpc(name, **args):
    return call("POST", f"/rest/v1/rpc/{name}", args, key=AKEY)[1]

def check(name, ok, info=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{info}]" if info else ""))

# 1. Tables exist (service) and are closed without login (public key)
for t in ["patient_checkins", "booking_requests", "push_subscriptions", "reminder_log", "app_settings", "app_secrets"]:
    s, b = call("GET", f"/rest/v1/{t}?select=*&limit=1")
    check(f"table {t} exists", s == 200, f"HTTP {s}")
    s2, b2 = call("GET", f"/rest/v1/{t}?select=*&limit=1", key=AKEY)
    check(f"table {t} closed without login", b2 == [] or s2 >= 400, f"HTTP {s2}")
s, b = call("GET", "/rest/v1/patients?select=portal_pin_hash,course_plan,homework,client_summary&limit=1")
check("new patient columns exist", s == 200, f"HTTP {s}")
s, b = call("GET", "/rest/v1/therapy_sessions?select=direction,details&limit=1")
check("new session columns exist", s == 200, f"HTTP {s}")
s, b = call("GET", "/rest/v1/app_settings?select=key,value")
settings = {r["key"]: r["value"] for r in (b or [])}
check("settings rows present", {"booking", "reminders", "push"} <= set(settings), ",".join(sorted(settings)))
print("booking enabled:", (settings.get("booking") or {}).get("enabled"), "| reminders enabled:", (settings.get("reminders") or {}).get("enabled"))
s, b = call("POST", "/rest/v1/rpc/portal_check", {"p_token": "x" * 32, "p_pin": None}, key=AKEY)
check("internal portal_check not callable by public", s >= 400, f"HTTP {s}")
check("wrong link gives nothing (old)", rpc("patient_portal", p_token="wrong-token-0000000000000000") is None)
v = rpc("patient_portal_v2", p_token="wrong-token-0000000000000000")
check("wrong link gives nothing (new)", isinstance(v, dict) and v.get("state") == "invalid")

# 2. Existing cabinet links still open
s, pats = call("GET", "/rest/v1/patients?select=access_token,portal_pin_hash&access_token=not.is.null&limit=500")
pats = pats or []
nopin = [p["access_token"] for p in pats if not p.get("portal_pin_hash") and p.get("access_token") and len(p["access_token"]) >= 20]
withpin = sum(1 for p in pats if p.get("portal_pin_hash"))
print(f"clients with a cabinet link: {len(pats)}, with PIN set: {withpin}")
old_ok = new_ok = 0
for tok in nopin[:10]:
    if isinstance(rpc("patient_portal", p_token=tok), dict):
        old_ok += 1
    v = rpc("patient_portal_v2", p_token=tok)
    if isinstance(v, dict) and v.get("state") == "ok":
        new_ok += 1
n = min(10, len(nopin))
check(f"existing links open in old cabinet ({old_ok}/{n})", old_ok == n)
check(f"existing links open in new cabinet ({new_ok}/{n})", new_ok == n)

# 3. Test patient
token = secrets.token_hex(16)
s, b = call("POST", "/rest/v1/patients", {"full_name": "ТЕСТ проверка кабинета (удалить)", "status": "course", "access_token": token},
            extra={"Prefer": "return=representation"})
pid = b[0]["id"] if s in (200, 201) and b else None
check("test patient created", pid, f"HTTP {s}")
booking_orig = settings.get("booking")
try:
    if pid:
        v = rpc("patient_portal_v2", p_token=token)
        check("new cabinet opens", v.get("state") == "ok" and v["patient"]["has_pin"] is False)
        check("set PIN", (rpc("patient_set_pin", p_token=token, p_pin=None, p_new_pin="4826") or {}).get("state") == "ok")
        check("asks for PIN", (rpc("patient_portal_v2", p_token=token) or {}).get("state") == "pin")
        w = rpc("patient_portal_v2", p_token=token, p_pin="1111") or {}
        check("wrong PIN refused", w.get("state") == "wrong" and w.get("left") == 4, json.dumps(w))
        check("right PIN opens", (rpc("patient_portal_v2", p_token=token, p_pin="4826") or {}).get("state") == "ok")
        check("old cabinet closed once PIN is set", rpc("patient_portal", p_token=token) is None)
        check("message with PIN", rpc("patient_send_message_v2", p_token=token, p_pin="4826", p_message="тест") is True)
        check("message without PIN refused", rpc("patient_send_message_v2", p_token=token, p_pin=None, p_message="тест") is False)
        # plan, homework, summary written as the CRM does
        s, _ = call("PATCH", f"/rest/v1/patients?id=eq.{pid}", {"course_plan": {"total": 10, "directions": ["head"], "goal": "тест"},
                    "homework": [{"text": "тест задание", "freq": "каждый день"}], "client_summary": "тест итог", "client_summary_at": "2026-12-18T00:00:00Z"})
        s2, _ = call("POST", "/rest/v1/therapy_sessions", {"patient_id": pid, "session_number": 1, "session_date": "2026-12-18",
                     "direction": "visceral", "details": {"zones": ["живот"], "client_note": "тест заметка"}})
        v = rpc("patient_portal_v2", p_token=token, p_pin="4826") or {}
        check("plan, homework and summary reach the cabinet", v.get("plan", {}).get("total") == 10 and len(v.get("homework") or []) == 1 and v.get("summary") == "тест итог", f"HTTP {s}")
        check("session note for client reaches the cabinet", any(x.get("client_note") == "тест заметка" and x.get("direction") == "visceral" for x in v.get("sessions") or []), f"HTTP {s2}")
        check("check-in saved", rpc("patient_checkin", p_token=token, p_pin="4826", p_pain=3, p_sleep=7, p_energy=6, p_homework_done=[0]) is True)
        check("second check-in within an hour updates it", rpc("patient_checkin", p_token=token, p_pin="4826", p_pain=2, p_sleep=8, p_energy=7) is True)
        s, ck = call("GET", f"/rest/v1/patient_checkins?select=pain&patient_id=eq.{pid}")
        check("one check-in row, updated", ck == [{"pain": 2}], json.dumps(ck))
        check("check-in without PIN refused", rpc("patient_checkin", p_token=token, p_pin=None, p_pain=1, p_sleep=1, p_energy=1) is False)
        check("booking off: no free times", rpc("patient_slots", p_token=token, p_pin="4826") == [])
        check("push subscribe", rpc("patient_push_subscribe", p_token=token, p_pin="4826", p_endpoint="https://example.invalid/test-" + token, p_p256dh="x", p_auth="y") is True)
        check("push unsubscribe", rpc("patient_push_unsubscribe", p_token=token, p_pin="4826", p_endpoint="https://example.invalid/test-" + token) is True)
        # Booking: switch on for a few seconds, book, switch back exactly as it was
        on = dict(booking_orig or {}); on["enabled"] = True
        call("PATCH", "/rest/v1/app_settings?key=eq.booking", {"value": on})
        slots = rpc("patient_slots", p_token=token, p_pin="4826") or []
        check("booking on: free times listed", len(slots) > 0, f"{len(slots)} times")
        if slots:
            r = rpc("patient_book", p_token=token, p_pin="4826", p_slot=slots[0], p_note="тест") or {}
            check("booking request made", r.get("state") == "ok", json.dumps(r))
            r2 = rpc("patient_book", p_token=token, p_pin="4826", p_slot=slots[0]) or {}
            check("same time cannot be booked twice", r2.get("state") == "taken", json.dumps(r2))
        call("PATCH", "/rest/v1/app_settings?key=eq.booking", {"value": booking_orig})
        s, br = call("GET", f"/rest/v1/booking_requests?select=status&patient_id=eq.{pid}")
        check("booking request stored as new", br == [{"status": "new"}], json.dumps(br))
        s, m = call("GET", f"/rest/v1/messages?select=message&patient_id=eq.{pid}")
        check("booking shows in chat", any("Заявка на запись" in (x.get("message") or "") for x in m or []), f"{len(m or [])} messages")
        # PIN lock after 5 wrong tries
        for i in range(4):
            rpc("patient_portal_v2", p_token=token, p_pin="0000")
        check("5 wrong PINs lock for 15 min", (rpc("patient_portal_v2", p_token=token, p_pin="0000") or {}).get("state") == "locked")
finally:
    s, b = call("GET", "/rest/v1/app_settings?select=value&key=eq.booking")
    if b and b[0]["value"] != booking_orig:
        call("PATCH", "/rest/v1/app_settings?key=eq.booking", {"value": booking_orig})
    s, b = call("GET", "/rest/v1/app_settings?select=value&key=eq.booking")
    check("booking setting back as it was", b and b[0]["value"] == booking_orig)
    if pid:
        for t in ["messages", "therapy_sessions", "patient_checkins", "booking_requests", "push_subscriptions", "appointments"]:
            call("DELETE", f"/rest/v1/{t}?patient_id=eq.{pid}")
        call("DELETE", f"/rest/v1/patients?id=eq.{pid}")
        left = 0
        for t in ["messages", "therapy_sessions", "patient_checkins", "booking_requests", "push_subscriptions"]:
            s, b = call("GET", f"/rest/v1/{t}?select=patient_id&patient_id=eq.{pid}")
            left += len(b or [])
        s, b = call("GET", f"/rest/v1/patients?select=id&id=eq.{pid}")
        left += len(b or [])
        check("test rows deleted", left == 0, f"{left} left")

print(f"\n{sum(results)} passed, {len(results) - sum(results)} failed")
sys.exit(0 if all(results) else 1)
