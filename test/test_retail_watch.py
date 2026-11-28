from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import retail_watch as rw
from serve import QuizHandler


M = ("magnit", "992369", "1000310526")
D = ("magnit", "992301", "1000310526")


class StockWatchTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.file = Path(self.tmp.name) / "watch.sqlite"
        self.now = 1800000000
        self.notify = Mock()
        self.answer = False
        self.watch = self.new_watch()

    def new_watch(self):
        return rw.StockWatch(self.file, reader=self.read, notifier=self.notify, clock=lambda: self.now)

    def read(self, store, branch, sku):
        return dict(store=store, branch=branch, sku=sku, available=self.answer,
                    live=True, checkedAt=self.now)

    def advance(self, answer):
        self.answer = answer
        self.now += rw.INTERVAL + 1
        self.watch.poll_one()

    def test_opt_in_and_fresh_baseline_followed_by_restock(self):
        self.assertFalse(self.watch.poll_one())
        self.watch.subscribe(*M)
        self.watch.subscribe(*M)
        self.watch.poll_one()
        self.assertEqual(len(self.watch.state()["subscriptions"]), 1)
        self.assertFalse(self.watch.state()["subscriptions"][0]["available"])
        self.advance(True)
        self.advance(True)
        self.advance(False)
        self.advance(True)
        self.assertEqual([event["branch"] for event in self.watch.state()["events"]], [M[1], M[1]])
        self.assertEqual(self.notify.call_count, 2)

    def test_subscriptions_and_history_survive_restart_and_unsubscribe(self):
        self.watch.subscribe(*M)
        self.watch.poll_one()
        self.watch = self.new_watch()
        self.advance(True)
        self.watch.unsubscribe(*M)
        self.assertFalse(self.watch.poll_one())
        self.assertEqual(len(self.new_watch().state()["events"]), 1)
        self.watch.subscribe(*M)
        self.watch.poll_one()
        self.assertEqual(self.notify.call_count, 1)

    def test_stale_unknown_and_wrong_branch_do_not_generate_events(self):
        self.watch.subscribe(*M)
        self.watch.poll_one()
        for replacement in [dict(branch=D[1]), dict(live=False), dict(checkedAt=self.now-300),
                            dict(sku="other"), dict(available=None)]:
            self.watch.reader = lambda *key: dict(self.read(*key), **replacement)
            self.advance(True)
        self.assertEqual(self.watch.state()["events"], [])
        self.watch.reader = self.read
        self.advance(True)  # fresh confirmation after the local server or shop was offline
        self.assertEqual(len(self.watch.state()["events"]), 1)
        self.advance(True)
        self.assertEqual(self.notify.call_count, 1)

    def test_branch_and_inflight_subscription_isolation(self):
        self.watch.subscribe(*M)
        self.watch.poll_one()
        self.watch.subscribe(*D)
        self.answer = True
        self.watch.poll_one()
        self.assertEqual(self.notify.call_count, 0)
        def resubscribe(*key):
            self.watch.unsubscribe(*key)
            self.watch.subscribe(*key)
            return self.read(*key)
        self.watch.reader = resubscribe
        self.advance(True)
        self.assertEqual(self.notify.call_count, 0)

    def test_five_manual_stock_and_unknown_sku_cannot_be_watched(self):
        with self.assertRaises(rw.Unsupported):
            self.watch.subscribe("five", "E427", M[2])
        for key in [("magnit","other",M[2]), ("magnit",M[1],"fake"), ("magnit",M[1],"2400010295")]:
            with self.assertRaises(ValueError):
                self.watch.subscribe(*key)
        self.assertEqual(self.watch.state()["subscriptions"], [])

    def test_local_http_api_supports_preview_and_rejects_other_origins(self):
        class QuietHandler(QuizHandler):
            def log_message(self, *args):
                pass

        with ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler) as server:
            server.stock_watch = self.watch
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            conn = HTTPConnection("127.0.0.1", server.server_port, timeout=3)
            try:
                def call(method, origin, command=None):
                    conn.request(method, "/api/retail/watch", json.dumps(command) if command else None,
                                 {"Origin": origin, "Content-Type": "application/json"})
                    response = conn.getresponse()
                    raw = response.read()
                    return response.status, response.getheader("Access-Control-Allow-Origin"), raw
                preview = "http://127.0.0.1:4173"
                cmd = dict(action="subscribe", store=M[0], branch=M[1], sku=M[2])
                self.assertEqual(call("OPTIONS", preview)[:2], (204, preview))
                self.assertEqual(call("POST", "https://example.com", cmd)[:2], (403, None))
                self.assertEqual(json.loads(call("GET", preview)[2])["subscriptions"], [])
                self.assertEqual(call("POST", preview, cmd)[:2], (200, preview))
                self.assertEqual(len(json.loads(call("GET", "null")[2])["subscriptions"]), 1)
                self.assertEqual(call("POST", preview, dict(cmd, store="five"))[0], 409)
                self.assertEqual(json.loads(call("POST", preview, dict(cmd, action="unsubscribe"))[2])["subscriptions"], [])
            finally:
                conn.close()
                server.shutdown()
                thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
