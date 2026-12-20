"""Puts the private book library into the closed Supabase bucket "library".

The book text never sits readable in this public repository. Step "key"
creates the bucket and a one-time key pair: the private half goes into the
closed bucket, only the public half is printed. The bundle is then committed
encrypted to that public half. Step "upload" takes the private half back,
decrypts the bundle on the runner, uploads every file and deletes the key.
"""
import json, os, subprocess, sys, urllib.request, urllib.parse, urllib.error

URL = "https://ytalluctuccinghqaotw.supabase.co"
KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
BUCKET = "library"
KEYPATH = "_upload/key.pem"
if not KEY:
    sys.exit("SUPABASE_SERVICE_KEY is missing")

def h(extra=None):
    d = {"apikey": KEY}
    if KEY.startswith("eyJ"):
        d["Authorization"] = "Bearer " + KEY
    d.update(extra or {})
    return d

def call(method, path, data=None, extra=None):
    req = urllib.request.Request(URL + path, data=data, headers=h(extra), method=method)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()

def put_file(name, body, ctype):
    p = "/storage/v1/object/%s/%s" % (BUCKET, urllib.parse.quote(name))
    st, b = call("POST", p, body, {"Content-Type": ctype, "x-upsert": "true", "cache-control": "3600"})
    if st >= 300:
        raise SystemExit("upload %s failed: %s %s" % (name, st, b[:200]))

mode = sys.argv[1]
if mode == "key":
    st, b = call("POST", "/storage/v1/bucket",
                 json.dumps({"id": BUCKET, "name": BUCKET, "public": False}).encode(),
                 {"Content-Type": "application/json"})
    print("bucket:", st, "(409 = already there)" if st in (400, 409) else "")
    st, b = call("GET", "/storage/v1/bucket/" + BUCKET)
    info = json.loads(b)
    print("bucket public:", info.get("public"))
    if info.get("public"):
        raise SystemExit("bucket must be private")
    subprocess.run(["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:4096", "-out", "key.pem"],
                   check=True, capture_output=True)
    pub = subprocess.run(["openssl", "pkey", "-in", "key.pem", "-pubout"], check=True, capture_output=True).stdout
    put_file(KEYPATH, open("key.pem", "rb").read(), "application/octet-stream")
    os.remove("key.pem")
    print("PUBLIC KEY BEGIN")
    print(pub.decode())
    print("PUBLIC KEY END")
elif mode == "upload":
    st, b = call("GET", "/storage/v1/object/%s/%s" % (BUCKET, KEYPATH))
    if st != 200:
        raise SystemExit("no key in the bucket: %s" % st)
    open("key.pem", "wb").write(b)
    d = "library-upload"
    subprocess.run(["openssl", "pkeyutl", "-decrypt", "-inkey", "key.pem", "-pkeyopt", "rsa_padding_mode:oaep",
                    "-pkeyopt", "rsa_oaep_md:sha256", "-in", d + "/bundle.key.enc", "-out", "aes.key"], check=True)
    os.remove("key.pem")
    subprocess.run("openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass file:aes.key -in %s/bundle.tar.enc | tar -xf - -C out"
                   % d, shell=True, check=True)
    os.remove("aes.key")
    n, size = 0, 0
    for root, _, files in os.walk("out"):
        for f in files:
            full = os.path.join(root, f)
            name = os.path.relpath(full, "out").replace(os.sep, "/")
            ctype = "application/json" if f.endswith(".json") else "image/jpeg" if f.endswith(".jpg") else "application/pdf" if f.endswith(".pdf") else "application/octet-stream"
            body = open(full, "rb").read()
            put_file(name, body, ctype)
            n += 1; size += len(body)
    st, _ = call("DELETE", "/storage/v1/object/%s" % BUCKET,
                 json.dumps({"prefixes": [KEYPATH]}).encode(), {"Content-Type": "application/json"})
    print("uploaded files:", n, "bytes:", size, "| key deleted:", st)
else:
    sys.exit("mode?")
