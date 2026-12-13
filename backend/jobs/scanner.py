"""Private ClamAV service. Only a complete, clean result permits processing."""
import socket
import struct
from time import monotonic


def command(name, path=None):
    deadline = monotonic() + 45
    with socket.create_connection(("scanner", 3310), timeout=3) as client:
        client.sendall(b"z" + name + b"\0")
        if path is not None:
            with path.open("rb") as source:
                while block := source.read(65536):
                    client.settimeout(max(0, deadline - monotonic()))
                    client.sendall(struct.pack("!I", len(block)) + block)
            client.sendall(bytes(4))
        response = bytearray()
        while len(response) < 512:
            client.settimeout(max(0, deadline - monotonic()))
            chunk = client.recv(512)
            if not chunk:
                break
            response.extend(chunk)
            if response.endswith(b"\0"):
                return bytes(response[:-1])
    raise OSError("Incomplete scanner response")


def ready():
    try:
        return command(b"PING") == b"PONG"
    except OSError:
        return False


def inspect_upload(path):
    if command(b"INSTREAM", path) != b"stream: OK":
        raise ValueError("File failed inspection")
