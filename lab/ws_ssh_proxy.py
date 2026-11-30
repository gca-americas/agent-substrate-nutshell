#!/usr/bin/env python3
"""OpenSSH ProxyCommand helper: tunnels raw SSH over HTTP/1.1 WebSocket (/ssh) into an Agent Substrate Actor."""
import base64
import os
import socket
import struct
import sys
import threading

WS_PORT = int(sys.argv[1])


def send_ws_frame(sock: socket.socket, data: bytes, opcode: int = 0x2):
    mask = os.urandom(4)
    n = len(data)
    hdr = bytearray([0x80 | opcode])
    if n < 126:
        hdr.append(0x80 | n)
    elif n < 65536:
        hdr.append(0x80 | 126)
        hdr.extend(struct.pack("!H", n))
    else:
        hdr.append(0x80 | 127)
        hdr.extend(struct.pack("!Q", n))
    hdr.extend(mask)
    masked = bytes(b ^ mask[i & 3] for i, b in enumerate(data))
    sock.sendall(bytes(hdr) + masked)


def main():
    sock = socket.create_connection(("127.0.0.1", WS_PORT), timeout=30)
    key = base64.b64encode(os.urandom(16)).decode()
    req = (
        f"GET /ssh HTTP/1.1\r\n"
        f"Host: 127.0.0.1:{WS_PORT}\r\n"
        f"Upgrade: websocket\r\n"
        f"Connection: Upgrade\r\n"
        f"Sec-WebSocket-Version: 13\r\n"
        f"Sec-WebSocket-Key: {key}\r\n\r\n"
    ).encode()
    sock.sendall(req)

    resp = b""
    while b"\r\n\r\n" not in resp:
        chunk = sock.recv(4096)
        if not chunk:
            os._exit(1)
        resp += chunk
    head, extra = resp.split(b"\r\n\r\n", 1)
    if b" 101 " not in head.splitlines()[0]:
        body = extra + sock.recv(4096)
        sys.stderr.write(head.decode(errors="replace") + "\n" + body.decode(errors="replace") + "\n")
        os._exit(1)

    sock.settimeout(None)

    def stdin_to_ws():
        try:
            while True:
                data = os.read(0, 16384)
                if not data:
                    send_ws_frame(sock, b"", opcode=0x8)
                    break
                send_ws_frame(sock, data, opcode=0x2)
        except Exception:
            pass

    threading.Thread(target=stdin_to_ws, daemon=True).start()

    buf = bytearray(extra)

    def read_bytes(n: int) -> bytes:
        while len(buf) < n:
            c = sock.recv(16384)
            if not c:
                raise EOFError()
            buf.extend(c)
        out = bytes(buf[:n])
        del buf[:n]
        return out

    try:
        while True:
            b0, b1 = read_bytes(2)
            opcode = b0 & 0x0F
            masked = bool(b1 & 0x80)
            length = b1 & 0x7F
            if length == 126:
                (length,) = struct.unpack("!H", read_bytes(2))
            elif length == 127:
                (length,) = struct.unpack("!Q", read_bytes(8))
            mask = read_bytes(4) if masked else None
            payload = read_bytes(length)
            if mask:
                payload = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
            if opcode == 0x8:
                break
            if opcode in (0x1, 0x2) and payload:
                os.write(1, payload)
    except EOFError:
        pass
    os._exit(0)


if __name__ == "__main__":
    main()
