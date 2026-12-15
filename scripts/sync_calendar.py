import os, re, json, datetime as dt, urllib.request
import icalendar, recurring_ical_events
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Asia/Dushanbe")
SKIP = re.compile(r"тайцзи|поехать|семинар|\bи\b", re.I)  # не персональные события

raw = urllib.request.urlopen(os.environ["ICAL_URL"], timeout=60).read()
cal = icalendar.Calendar.from_ical(raw)
now = dt.datetime.now(TZ)
events = recurring_ical_events.of(cal).between(now - dt.timedelta(days=60), now + dt.timedelta(days=90))
out = []
for ev in events:
    title = str(ev.get("SUMMARY", "")).strip()
    s = ev.decoded("DTSTART")
    if not isinstance(s, dt.datetime) or not title or SKIP.search(title):
        continue
    e = ev.decoded("DTEND") if ev.get("DTEND") else s + dt.timedelta(hours=1)
    s, e = s.astimezone(TZ), e.astimezone(TZ)
    out.append({"id": f"{ev.get('UID')}_{s.strftime('%Y%m%dT%H%M')}", "title": title,
                "start": s.isoformat(), "end": e.isoformat()})
out.sort(key=lambda x: x["start"])

# События пишутся прямо в базу (таблица calendar_events, читать может только администратор),
# а не в открытый файл на GitHub.
key = os.environ["SUPABASE_SERVICE_KEY"].strip()
url = os.environ.get("SUPABASE_URL", "https://ytalluctuccinghqaotw.supabase.co").rstrip("/")
extra = []
if os.path.exists("shared/calendar-extra.json"):
    extra = [dict(x, source="extra") for x in json.load(open("shared/calendar-extra.json", encoding="utf-8"))]
events = list({e["id"]: e for e in out + extra}.values())  # без повторов по id
body = json.dumps({"p_events": events,
                   "p_from": (now - dt.timedelta(days=60)).isoformat(),
                   "p_to": (now + dt.timedelta(days=90)).isoformat()}).encode()
headers = {"apikey": key, "Content-Type": "application/json"}
if key.startswith("eyJ"):
    headers["Authorization"] = "Bearer " + key
req = urllib.request.Request(url + "/rest/v1/rpc/replace_calendar_events", data=body, headers=headers, method="POST")
with urllib.request.urlopen(req, timeout=60) as r:
    print(len(out), "calendar events,", len(extra), "extra; database answered", r.status, r.read()[:50])
