#!/usr/bin/env python3
"""Tiny CI-only SMTP sink. Captures messages locally; it never relays email."""
from __future__ import annotations

import argparse
import socketserver
from email import policy
from email.parser import BytesParser
from pathlib import Path


class SMTPHandler(socketserver.StreamRequestHandler):
    def handle(self) -> None:
        self.wfile.write(b"220 arena-ci-smtp ESMTP ready\r\n")
        while True:
            line = self.rfile.readline()
            if not line:
                return
            command = line.decode("utf-8", "replace").strip()
            verb = command.split(" ", 1)[0].upper()

            if verb in {"EHLO", "HELO"}:
                self.wfile.write(b"250-arena-ci-smtp\r\n250 SIZE 10485760\r\n")
            elif verb in {"MAIL", "RCPT"}:
                self.wfile.write(b"250 OK\r\n")
            elif verb == "AUTH":
                self.wfile.write(b"235 Authentication accepted by CI sink\r\n")
            elif verb == "NOOP":
                self.wfile.write(b"250 OK\r\n")
            elif verb == "RSET":
                self.wfile.write(b"250 Reset\r\n")
            elif verb == "DATA":
                self.wfile.write(b"354 End data with <CR><LF>.<CR><LF>\r\n")
                chunks: list[bytes] = []
                while True:
                    item = self.rfile.readline()
                    if not item or item in (b".\r\n", b".\n"):
                        break
                    if item.startswith(b".."):
                        item = item[1:]
                    chunks.append(item)
                message = BytesParser(policy=policy.default).parsebytes(b"".join(chunks))
                with self.server.capture_path.open("a", encoding="utf-8") as output:
                    output.write(message.as_string(policy=policy.default))
                    output.write("\n--- DECODED MESSAGE CONTENT ---\n")
                    for part in message.walk():
                        if part.get_content_type() in {"text/plain", "text/html"}:
                            try:
                                output.write(str(part.get_content()))
                                output.write("\n")
                            except (LookupError, UnicodeDecodeError):
                                continue
                    output.write("\n--- END MESSAGE ---\n")
                self.wfile.write(b"250 Message accepted for local CI test\r\n")
            elif verb == "QUIT":
                self.wfile.write(b"221 Bye\r\n")
                return
            else:
                self.wfile.write(b"250 OK\r\n")


class SMTPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=1025)
    parser.add_argument("--capture", type=Path, required=True)
    args = parser.parse_args()
    args.capture.parent.mkdir(parents=True, exist_ok=True)
    args.capture.write_text("", encoding="utf-8")
    with SMTPServer((args.host, args.port), SMTPHandler) as server:
        server.capture_path = args.capture
        server.serve_forever(poll_interval=0.25)


if __name__ == "__main__":
    main()
