#!/bin/sh
# Bấm đúp để chạy trang web trên máy (không cần mạng nếu đã chạy tai_offline.py).
cd "$(dirname "$0")" || exit 1
(sleep 1; open http://localhost:8000) &
exec python3 -m http.server 8000 --bind 127.0.0.1
