import json
import os
import sys
import urllib.parse
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from backend import db, fetcher  # noqa: E402


class WeatherRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(HTTPStatus.NO_CONTENT)
        self.end_headers()

    def _send_json(self, payload: dict | list, status: int = HTTPStatus.OK):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        params = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            self._send_json({"status": "ok", "stats": db.get_db_stats()})
            return

        if path == "/api/weather":
            try:
                lat = float(params.get("lat", [None])[0])
                lon = float(params.get("lon", [None])[0])
            except (TypeError, ValueError):
                self._send_json({"error": "유효한 lat, lon 파라미터가 필요합니다."}, HTTPStatus.BAD_REQUEST)
                return

            name = params.get("name", [None])[0]
            force = params.get("force", ["0"])[0] in ("1", "true", "yes")
            region_type = params.get("region_type", ["user"])[0]

            try:
                result = fetcher.ingest_location(
                    lat, lon, custom_name=name, force=force, region_type=region_type
                )
                self._send_json(result)
            except Exception as exc:
                self._send_json(
                    {"error": f"날씨 데이터를 가져오는 중 오류가 발생했습니다: {exc}"},
                    HTTPStatus.BAD_GATEWAY,
                )
            return

        if path == "/api/cities":
            self._send_json({"cities": db.get_stored_cities(), "stats": db.get_db_stats()})
            return

        if path == "/api/history":
            try:
                location_id = int(params.get("location_id", [None])[0])
            except (TypeError, ValueError):
                self._send_json({"error": "location_id가 필요합니다."}, HTTPStatus.BAD_REQUEST)
                return

            limit = min(max(int(params.get("limit", ["15"])[0]), 1), 50)
            self._send_json({"history": db.get_location_history(location_id, limit=limit)})
            return

        if path == "/api/geocode":
            q = (params.get("q", [""])[0] or "").strip()
            if not q:
                self._send_json({"results": []})
                return
            try:
                results = fetcher.search_cities(q)
                self._send_json({"results": results})
            except Exception as exc:
                self._send_json({"results": [], "error": str(exc)}, HTTPStatus.BAD_GATEWAY)
            return

        if path == "/api/ip-location":
            info = fetcher.get_ip_location()
            if info:
                self._send_json(info)
            else:
                self._send_json({"error": "IP 위치 조회 실패"}, HTTPStatus.BAD_GATEWAY)
            return

        if path.startswith("/backend/"):
            self.send_error(HTTPStatus.FORBIDDEN, "Access denied")
            return

        super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/ingest":
            result = fetcher.seed_default_cities(force=True)
            self._send_json(result)
            return

        self._send_json({"error": "지원하지 않는 엔드포인트입니다."}, HTTPStatus.NOT_FOUND)

    def log_message(self, format, *args):
        # Keep console output concise
        sys.stdout.write(f"[API] {self.address_string()} - {format % args}\n")


def run_server(port: int = 8000):
    db.init_db()
    stats = db.get_db_stats()
    if stats["locations_count"] == 0:
        print("[Init] DB가 비어 있어 주요 도시 공식 날씨 데이터를 적재합니다...")
        fetcher.seed_default_cities(force=True)

    server = ThreadingHTTPServer(("127.0.0.1", port), WeatherRequestHandler)
    print(f"Weather App Backend running at http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        server.server_close()


if __name__ == "__main__":
    port_arg = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    run_server(port_arg)
