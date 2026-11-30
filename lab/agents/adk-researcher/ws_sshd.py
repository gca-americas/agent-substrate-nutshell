"""Server-side WebSocket (/ssh) <-> User-Space AsyncSSH (127.0.0.1:2222) inside gVisor Actors."""
import asyncio
import base64
import hashlib
import os
import socket
import struct
import threading
import time

import asyncssh

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
SSH_PORT = 2222
AUTH_KEYS = "/root/.ssh/authorized_keys"
_START_LOCK = threading.Lock()
_STARTED = False
_LAST_ERR = ""


class _ActorSSHServer(asyncssh.SSHServer):
    def begin_auth(self, username: str) -> bool:
        return True


async def _handle_ssh_process(process: asyncssh.SSHServerProcess):
    cmd = process.command
    env = os.environ.copy()
    env.setdefault("TERM", "xterm-256color")
    env.setdefault("HOME", "/root")
    args = ["/bin/bash", "-lc", cmd] if cmd else ["/bin/bash", "-i"]
    proc = await asyncio.create_subprocess_exec(
        *args,
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        env=env,
    )

    async def pump_in():
        try:
            while not process.stdin.at_eof():
                data = await process.stdin.read(16384)
                if not data:
                    break
                proc.stdin.write(data)
                await proc.stdin.drain()
        except Exception:
            pass
        finally:
            try:
                proc.stdin.close()
            except Exception:
                pass

    async def pump_out(stream, writer):
        try:
            while True:
                data = await stream.read(16384)
                if not data:
                    break
                writer.write(data)
        except Exception:
            pass

    in_task = asyncio.create_task(pump_in())
    await asyncio.gather(pump_out(proc.stdout, process.stdout), pump_out(proc.stderr, process.stderr))
    rc = await proc.wait()
    in_task.cancel()
    process.exit(rc)


def _run_ssh_loop():
    global _LAST_ERR
    try:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        host_key = asyncssh.generate_private_key("ssh-ed25519")
        loop.run_until_complete(
            asyncssh.create_server(
                _ActorSSHServer,
                "127.0.0.1",
                SSH_PORT,
                server_host_keys=[host_key],
                authorized_client_keys=AUTH_KEYS,
                process_factory=_handle_ssh_process,
                encoding=None,
            )
        )
        loop.run_forever()
    except Exception as exc:
        _LAST_ERR = repr(exc)


def ensure_sshd_running() -> str:
    global _STARTED
    try:
        s = socket.create_connection(("127.0.0.1", SSH_PORT), timeout=0.25)
        s.close()
        return "already-running"
    except OSError:
        pass

    with _START_LOCK:
        if not _STARTED:
            _STARTED = True
            threading.Thread(target=_run_ssh_loop, daemon=True).start()

    for _ in range(30):
        time.sleep(0.1)
        try:
            s = socket.create_connection(("127.0.0.1", SSH_PORT), timeout=0.2)
            s.close()
            return "started"
        except OSError:
            continue
    return f"failed: {_LAST_ERR}"


def handle_ws_ssh(handler) -> bool:
    if handler.path == "/ssh-diag":
        status = ensure_sshd_running()
        body = f"status={status}\nlast_err={_LAST_ERR}\n".encode()
        handler.send_response(200)
        handler.send_header("Content-Type", "text/plain")
        handler.send_header("Content-Length", str(len(body)))
        handler.end_headers()
        handler.wfile.write(body)
        return True

    if handler.path != "/ssh" or handler.headers.get("Upgrade", "").lower() != "websocket":
        return False

    status = ensure_sshd_running()
    try:
        ssh_sock = socket.create_connection(("127.0.0.1", SSH_PORT), timeout=5)
        ssh_sock.settimeout(None)
    except Exception as exc:
        msg = f"asyncssh connect failed ({exc}); status={status}; err={_LAST_ERR}\n".encode()
        handler.send_response(500)
        handler.send_header("Content-Type", "text/plain")
        handler.send_header("Content-Length", str(len(msg)))
        handler.end_headers()
        handler.wfile.write(msg)
        return True

    ws_key = handler.headers.get("Sec-WebSocket-Key", "")
    accept = base64.b64encode(hashlib.sha1((ws_key + WS_GUID).encode()).digest()).decode()
    handler.close_connection = True
    client_sock: socket.socket = handler.connection
    client_sock.settimeout(None)
    raw_resp = (
        "HTTP/1.1 101 Switching Protocols\r\n"
        "Upgrade: websocket\r\n"
        "Connection: Upgrade\r\n"
        f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
    ).encode()
    client_sock.sendall(raw_resp)

    def ssh_to_ws():
        try:
            while True:
                data = ssh_sock.recv(16384)
                if not data:
                    client_sock.sendall(b"\x88\x00")
                    break
                n = len(data)
                if n < 126:
                    hdr = bytes([0x82, n])
                else:
                    hdr = b"\x82\x7e" + struct.pack("!H", n)
                client_sock.sendall(hdr + data)
        except Exception:
            pass
        finally:
            try:
                client_sock.close()
            except Exception:
                pass

    t = threading.Thread(target=ssh_to_ws, daemon=True)
    t.start()

    def recv_exact(n: int) -> bytes:
        buf = bytearray()
        while len(buf) < n:
            c = handler.rfile.read(n - len(buf))
            if not c:
                raise EOFError()
            buf.extend(c)
        return bytes(buf)

    try:
        while True:
            b0, b1 = recv_exact(2)
            opcode = b0 & 0x0F
            masked = bool(b1 & 0x80)
            length = b1 & 0x7F
            if length == 126:
                (length,) = struct.unpack("!H", recv_exact(2))
            elif length == 127:
                (length,) = struct.unpack("!Q", recv_exact(8))
            mask = recv_exact(4) if masked else None
            payload = recv_exact(length)
            if mask:
                payload = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
            if opcode == 0x8:
                break
            if opcode in (0x1, 0x2) and payload:
                ssh_sock.sendall(payload)
    except Exception:
        pass
    finally:
        try:
            ssh_sock.close()
        except Exception:
            pass
    t.join(timeout=1.0)
    return True
