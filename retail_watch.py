"""Local, opt-in watches for fresh branch-specific stock changes."""

from base64 import b64encode
from contextlib import closing, contextmanager
from functools import lru_cache
import json
import logging
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import threading
import time

import retail_magnit


INTERVAL = 15 * 60
READY = {"ready", "Готовая еда", "Готовые блюда"}


class Unsupported(ValueError):
    pass


@lru_cache(maxsize=1)
def seeds():
    return {s["path"].split("/product/")[1].split("-")[0]: s
            for s in retail_magnit._read("magnit-seeds.json") if s.get("category") in READY}


def descriptor(store, branch, sku):
    if store == "five":
        raise Unsupported("У Пятёрочки пока нет свежих данных об остатках по филиалам.")
    if store != "magnit" or branch not in retail_magnit.BRANCHES or sku not in seeds():
        raise ValueError("Готовый товар или филиал не найден.")
    # Seed the display name only. Baseline stock must come from a new, verified request.
    catalog = retail_magnit._read(f"magnit-{branch}.json")
    product = next((p for p in catalog["products"] if p["id"] == sku), None)
    if not product:
        product = retail_magnit.fetch_product(branch, seeds()[sku])
    return product["name"], catalog["address"]


def fresh_observation(store, branch, sku):
    if store != "magnit":
        raise Unsupported("Нет свежего источника остатков.")
    product = retail_magnit.fetch_product(branch, seeds()[sku])
    # fetch_product verifies both the storefront address and the product's storeCode.
    return dict(store=store, branch=branch, sku=product["id"], available=product["available"],
                live=True, checkedAt=time.time())


def windows_notification(event):
    if sys.platform != "win32":
        return
    # Keep product names out of executable PowerShell. The tray icon lives long
    # enough for Explorer to display the native notification without a browser.
    script = r"""
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$tray = New-Object System.Windows.Forms.NotifyIcon
try {
    $tray.Icon = [System.Drawing.SystemIcons]::Information
    $tray.Text = 'Рацион'
    $tray.Visible = $true
    $tray.ShowBalloonTip(10000, 'Снова в наличии', $env:KUBAN_STOCK_MESSAGE, [System.Windows.Forms.ToolTipIcon]::Info)
    $until = [DateTime]::UtcNow.AddSeconds(12)
    while ([DateTime]::UtcNow -lt $until) {
        [System.Windows.Forms.Application]::DoEvents()
        Start-Sleep -Milliseconds 200
    }
} finally { $tray.Dispose() }
"""
    environment = dict(os.environ, KUBAN_STOCK_MESSAGE=event["name"] + "\n" + event["address"])
    subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-STA", "-WindowStyle", "Hidden",
                    "-EncodedCommand", b64encode(script.encode("utf-16le")).decode("ascii")],
                   stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                   creationflags=subprocess.CREATE_NO_WINDOW, timeout=35, env=environment, check=True)


class StockWatch:
    def __init__(self, database, reader=fresh_observation, notifier=windows_notification, clock=time.time):
        self.database = Path(database)
        self.database.parent.mkdir(parents=True, exist_ok=True)
        self.reader, self.notifier, self.clock = reader, notifier, clock
        self.wake = threading.Event()
        self.stopped = threading.Event()
        with self.connect() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS subscription (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, store TEXT, branch TEXT, sku TEXT,
                    name TEXT, address TEXT, available INTEGER, confirmed REAL, attempt REAL,
                    status TEXT NOT NULL DEFAULT 'waiting', due REAL NOT NULL DEFAULT 0,
                    UNIQUE(store,branch,sku));
                CREATE TABLE IF NOT EXISTS event (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, store TEXT, branch TEXT, sku TEXT,
                    name TEXT, address TEXT, createdAt REAL NOT NULL);
            """)

    @contextmanager
    def connect(self):
        with closing(sqlite3.connect(self.database, timeout=8)) as db, db:
            db.row_factory = sqlite3.Row
            yield db

    def subscribe(self, store, branch, sku):
        name, address = descriptor(store, branch, sku)
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            key = (store, branch, sku)
            if db.execute("SELECT 1 FROM subscription WHERE store=? AND branch=? AND sku=?", key).fetchone():
                return
            if db.execute("SELECT count(*) FROM subscription").fetchone()[0] >= 60:
                raise ValueError("Уже есть 60 подписок. Отключите один из товаров.")
            db.execute("INSERT INTO subscription(store,branch,sku,name,address) VALUES(?,?,?,?,?)",
                       (*key, name, address))
        self.wake.set()

    def unsubscribe(self, store, branch, sku):
        with self.connect() as db:
            db.execute("DELETE FROM subscription WHERE store=? AND branch=? AND sku=?", (store, branch, sku))

    def state(self):
        with self.connect() as db:
            subscriptions = [dict(s) for s in db.execute(
                "SELECT store,branch,sku,name,address,available,confirmed,attempt,status FROM subscription ORDER BY id")]
            events = [dict(e) for e in db.execute("SELECT * FROM event ORDER BY id DESC LIMIT 100")]
        for sub in subscriptions:
            if sub["available"] is not None:
                sub["available"] = bool(sub["available"])
        return dict(subscriptions=subscriptions, events=events, intervalMinutes=INTERVAL // 60)

    def poll_one(self):
        now = self.clock()
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT * FROM subscription WHERE due<=? ORDER BY due,id LIMIT 1", (now,)).fetchone()
            if not row:
                return False
            db.execute("UPDATE subscription SET due=?, attempt=? WHERE id=?", (now + INTERVAL, now, row["id"]))
        key = tuple(row[k] for k in ("store", "branch", "sku"))
        try:
            observed = self.reader(*key)
        except (ValueError, OSError, EOFError, KeyError, IndexError, TypeError, RecursionError):
            observed = {}
        checked = observed.get("checkedAt")
        valid = (observed.get("live") is True and type(observed.get("available")) is bool
                 and tuple(observed.get(k) for k in ("store", "branch", "sku")) == key
                 and type(checked) in (int, float) and 0 <= self.clock() - checked <= 120)
        event = None
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            # Delete/resubscribe produces a new id; overlapping check attempts with
            # a newer lease also suppress obsolete responses.
            current = db.execute("SELECT * FROM subscription WHERE id=? AND attempt=?", (row["id"], now)).fetchone()
            if not current:
                return True
            previous = current["confirmed"]
            if not valid or (previous is not None and checked <= previous):
                db.execute("UPDATE subscription SET status='unknown' WHERE id=?", (row["id"],))
                return True
            available = observed["available"]
            db.execute("UPDATE subscription SET available=?,confirmed=?,status=? WHERE id=?",
                       (available, checked, "available" if available else "unavailable", row["id"]))
            if current["available"] == 0 and available:
                event = dict(zip(("store","branch","sku"), key), name=current["name"],
                             address=current["address"], createdAt=checked)
                db.execute("INSERT INTO event(store,branch,sku,name,address,createdAt) "
                           "VALUES(:store,:branch,:sku,:name,:address,:createdAt)", event)
                db.execute("DELETE FROM event WHERE id <= (SELECT max(id) - 100 FROM event)")
        if event:
            try:
                self.notifier(event)
            except (OSError, subprocess.SubprocessError):
                logging.exception("Windows не показала уведомление о поступлении")
        return True

    def start(self):
        def work():
            while not self.stopped.is_set():
                self.wake.clear()
                try:
                    busy = self.poll_one()
                except Exception:
                    logging.exception("Ошибка локальной проверки остатков")
                    busy = False
                self.wake.wait(1 if busy else 60)
        threading.Thread(target=work, name="retail-stock-watch", daemon=True).start()

    def stop(self):
        self.stopped.set()
        self.wake.set()


def local_database():
    base = os.environ.get("LOCALAPPDATA") or os.environ.get("XDG_STATE_HOME") or Path.home() / ".local" / "state"
    return Path(base) / "KrasnodarRacion" / "stock-watch.sqlite3"
