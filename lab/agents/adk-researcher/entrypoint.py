import http.server
import json
import os
import runpy
import threading

# Inside a gVisor Actor sandbox, GKE's node metadata server (169.254.169.254) is
# intentionally blocked so multi-tenant Actors cannot steal the WorkerPod's IAM identity.
# This lightweight local metadata responder lets standard Google Cloud SDKs (like unmodified
# Google ADK) discover Application Default Credentials normally while sending a placeholder
# header that Agent Substrate's `atenet-egress` swaps for a fresh Gemini Platform token!
PROJECT_ID = os.environ.get("GOOGLE_CLOUD_PROJECT", "my-gcp-project")


class MetadataStub(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        self.send_response(200)
        self.send_header("Metadata-Flavor", "Google")
        if "/token" in self.path:
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({
                "access_token": "placeholder-injected-by-atenet-egress",
                "expires_in": 86400,
                "token_type": "Bearer",
            }).encode())
            return
        if "recursive=true" in self.path:
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({
                "email": f"actor@{PROJECT_ID}.iam.gserviceaccount.com",
                "scopes": ["https://www.googleapis.com/auth/cloud-platform"],
            }).encode())
        elif "project-id" in self.path:
            self.send_header("Content-Type", "text/plain")
            self.end_headers()
            self.wfile.write(PROJECT_ID.encode())
        else:
            self.send_header("Content-Type", "text/plain")
            self.end_headers()
            self.wfile.write(f"actor@{PROJECT_ID}.iam.gserviceaccount.com".encode())


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 18321), MetadataStub)
threading.Thread(target=srv.serve_forever, daemon=True).start()
os.environ.setdefault("GCE_METADATA_HOST", "127.0.0.1:18321")

runpy.run_path("/app/app.py", run_name="__main__")
