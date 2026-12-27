import glob, os, secrets, subprocess, threading, time, urllib.request, json
from huggingface_hub import hf_hub_download

IDLE_MIN = 25  # auto-sleep only after 25 idle minutes AFTER the first real API request
TOKEN = secrets.token_urlsafe(32)
open("/content/glimmer_token.txt", "w").write(TOKEN)
open("/content/glimmer_last_req", "w").write("0")

# Clean any stale processes from a previous cell run
subprocess.run("pkill -f '/content/llama.*llama-server' ; pkill -f /content/glimmer_proxy.py ; pkill -f '/usr/local/bin/cloudflared tunnel'", shell=True)
time.sleep(1)

# 1. llama.cpp b13368 CUDA 13.5 prebuilt (matches Colab CUDA 13.x libcudart/libcublas.so.13)
#    + vetted Unsloth UD-IQ4_XS (0.0372 BF16 KLD) + official Meta DFlash-2 INT4/Q4_K drafter
if not glob.glob("/content/llama/**/llama-server", recursive=True):
    subprocess.run(
        "curl -fsSL https://github.com/ggml-org/llama.cpp/releases/download/b13368/llama-b13368-bin-ubuntu-cuda-13.5-x64.tar.gz -o /tmp/llama.tgz "
        "&& mkdir -p /content/llama && tar -xzf /tmp/llama.tgz -C /content/llama --strip-components=1",
        shell=True, check=True)
LLAMA = sorted(glob.glob("/content/llama/**/llama-server", recursive=True))[-1]
os.chmod(LLAMA, 0o755)
print("LLAMA_SERVER", LLAMA, flush=True)

MODEL = hf_hub_download(
    repo_id="unsloth/Muse-Glimmer-1.5-30B-GGUF",
    filename="Muse-Glimmer-1.5-30B-UD-IQ4_XS.gguf",
    local_dir="/content")
print("MODEL", MODEL, round(os.path.getsize(MODEL)/2**30, 2), "GiB", flush=True)

DRAFTER = hf_hub_download(
    repo_id="meta-models/Muse-Glimmer-1.5-30B-GGUF",
    filename="dflash-Muse-Glimmer-1.5-30B-INT4-Q4_K.gguf",
    local_dir="/content")
print("DFRAFTER", DRAFTER, round(os.path.getsize(DRAFTER)/2**30, 3), "GiB", flush=True)

srv = subprocess.Popen(
    [LLAMA, "--model", MODEL, "-md", DRAFTER,
     "--spec-type", "draft-dflash2", "--spec-draft-n-max", "15",
     "-ngl", "99", "-ngld", "999", "-fa", "on",
     "-c", "8192", "--cache-type-k", "q8_0", "--cache-type-v", "q8_0",
     "--host", "127.0.0.1", "--port", "8000", "--alias", "glimmer_1_5"],
    stdout=open("/content/glimmer_server.log", "w"), stderr=subprocess.STDOUT)
ready = False
for _ in range(180):
    if srv.poll() is not None:
        print("LLAMA_SERVER EXITED", srv.returncode, flush=True)
        break
    try:
        models = json.load(urllib.request.urlopen("http://127.0.0.1:8000/v1/models", timeout=2))
        print("MODEL READY:", models, flush=True)
        ready = True
        break
    except Exception:
        time.sleep(1)
if not ready:
    print("SERVER LOG TAIL:", open("/content/glimmer_server.log", errors="replace").read()[-3000:], flush=True)
    raise SystemExit("llama-server failed to become ready")

print("DFlash startup lines:", flush=True)
for line in open("/content/glimmer_server.log", errors="replace"):
    if any(k in line.lower() for k in ("dflash", "draft", "spec", "offloaded", "cuda0")):
        print("  " + line.rstrip()[:220], flush=True)

# 2. Bearer-auth reverse proxy + idle watchdog -> runtime.unassign()
proxy_code = r'''
import os, threading, time, urllib.request, urllib.error
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
TOKEN = open("/content/glimmer_token.txt").read().strip()
IDLE_SEC = float(os.environ.get("GLIMMER_IDLE_SEC", "1500"))
def mark_request():
    open("/content/glimmer_last_req", "w").write(str(time.time()))
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle_req(self):
        if self.path == "/health":
            self.send_response(200); self.end_headers(); self.wfile.write(b'{"ok":true}'); return
        auth = self.headers.get("Authorization")
        if auth != ("Bearer " + TOKEN) and self.headers.get("x-api-key") != TOKEN:
            self.send_response(401); self.end_headers(); self.wfile.write(b'{"error":"unauthorized"}'); return
        mark_request()
        body = self.rfile.read(int(self.headers.get("Content-Length", "0"))) if self.command in ("POST", "PUT") else None
        hdrs = {k: v for k, v in self.headers.items() if k.lower() not in ("host", "authorization", "x-api-key", "content-length")}
        req = urllib.request.Request("http://127.0.0.1:8000" + self.path, data=body, method=self.command, headers=hdrs)
        try:
            with urllib.request.urlopen(req, timeout=600) as r:
                self.send_response(r.status)
                for k, v in r.headers.items():
                    if k.lower() not in ("transfer-encoding", "connection", "content-length"): self.send_header(k, v)
                if "text/event-stream" in r.headers.get("Content-Type", ""):
                    self.send_header("Cache-Control", "no-cache")
                    self.end_headers()
                    while True:
                        chunk = r.read(256)
                        if not chunk: break
                        self.wfile.write(chunk); self.wfile.flush()
                else:
                    data = r.read()
                    self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
        except urllib.error.HTTPError as e:
            data = e.read(); self.send_response(e.code); self.end_headers(); self.wfile.write(data)
    do_GET = do_POST = do_PUT = do_DELETE = handle_req
def watchdog():
    while True:
        time.sleep(15)
        try:
            last = float(open("/content/glimmer_last_req").read().strip() or "0")
        except Exception:
            last = 0
        if last > 0 and time.time() - last > IDLE_SEC:
            print("GLIMMER IDLE SLEEP (25 min after last request): unassigning Colab runtime", flush=True)
            try:
                from google.colab import runtime; runtime.unassign()
            except Exception as e:
                print("unassign error:", e, flush=True)
            os._exit(0)
threading.Thread(target=watchdog, daemon=True).start()
ThreadingHTTPServer(("127.0.0.1", 8765), H).serve_forever()
'''
open("/content/glimmer_proxy.py", "w").write(proxy_code)
proxy = subprocess.Popen(["python3", "/content/glimmer_proxy.py"],
                         stdout=open("/content/glimmer_proxy.log", "w"), stderr=subprocess.STDOUT)

# 3. Private Cloudflare quick tunnel (http2, authenticated via Bearer token above)
if not os.path.exists("/usr/local/bin/cloudflared"):
    subprocess.run(["curl", "-fsSL",
                    "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64",
                    "-o", "/usr/local/bin/cloudflared"], check=True)
    subprocess.run(["chmod", "+x", "/usr/local/bin/cloudflared"], check=True)
tun = subprocess.Popen(["/usr/local/bin/cloudflared", "tunnel", "--no-autoupdate", "--protocol", "http2",
                        "--url", "http://127.0.0.1:8765"],
                       stdout=open("/content/glimmer_tunnel.log", "w"), stderr=subprocess.STDOUT)
url = None
for _ in range(90):
    try:
        for line in open("/content/glimmer_tunnel.log", errors="replace"):
            if "trycloudflare.com" in line and "https://" in line:
                url = "https://" + line.split("https://")[1].split()[0].strip()
                break
    except FileNotFoundError:
        pass
    if url: break
    time.sleep(1)
print("GLIMMER_API_URL =", url, flush=True)
print("GLIMMER_TOKEN =", TOKEN, flush=True)
print("IDLE_SLEEP_MIN =", IDLE_MIN, flush=True)
