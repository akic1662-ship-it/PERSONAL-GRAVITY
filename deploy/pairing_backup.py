#!/usr/bin/env python3
"""Backup pairing data or restore it into a newly created private directory."""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile

DATA = "pairing.json"
LEDGER = "pairing.json.removals"
KEY = re.compile(r"[A-Za-z0-9_-]{24}:[a-f0-9]{64}")


def journal(value):
    if not isinstance(value, dict) or any(
        not KEY.fullmatch(key) or reason not in {"withdrawn", "removed"}
        for key, reason in value.items()
    ):
        raise ValueError("Invalid removal ledger")
    return value


def read(path, default):
    return json.loads(path.read_text()) if path.exists() else default


def payload(rows, removals, close=False):
    if not isinstance(rows, list):
        raise ValueError("Invalid pairing store")
    for invite in rows:
        if close:
            invite["accepting"] = False
        for row in invite["participants"]:
            removal = removals.get(f'{invite["invitationId"]}:{row["participantHash"]}')
            if removal:
                row["connection"] = None
                row["removal"] = removal
    return {DATA: rows, LEDGER: removals}


def backup(source, destination):
    destination.mkdir(mode=0o700, parents=True, exist_ok=True)
    # Read rows first. Any tombstone already durable by the ledger read wins.
    rows = read(source / DATA, [])
    files = payload(rows, journal(read(source / LEDGER, {})))
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    archive = destination / f"pairing-{stamp}.zip"
    fd, temp_name = tempfile.mkstemp(dir=destination)
    try:
        with os.fdopen(fd, "wb") as file:
            with ZipFile(file, "w", ZIP_DEFLATED) as output:
                for filename, value in files.items():
                    output.writestr(filename, json.dumps(value, ensure_ascii=False))
            file.flush()
            os.fsync(file.fileno())
        os.link(temp_name, archive)
    finally:
        os.unlink(temp_name)
    print(archive)


def restore(archive, destination, current_ledger):
    with ZipFile(archive) as source:
        if sorted(source.namelist()) != sorted([DATA, LEDGER]):
            raise ValueError("Backup must contain exactly the canonical pairing files")
        rows = json.loads(source.read(DATA))
        old_ledger = journal(json.loads(source.read(LEDGER)))
    # An authoritative copy is mandatory. An older backup may contain revoked data.
    latest = journal(json.loads(current_ledger.read_text()))
    files = payload(rows, old_ledger | latest, close=True)
    destination.mkdir(mode=0o700)
    for filename, value in files.items():
        fd = os.open(destination / filename, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as output:
            json.dump(value, output, ensure_ascii=False)
            output.flush()
            os.fsync(output.fileno())
    print(destination)


parser = argparse.ArgumentParser(description=__doc__)
commands = parser.add_subparsers(dest="command", required=True)
for command in ("backup", "restore"):
    sub = commands.add_parser(command)
    sub.add_argument("source", type=Path)
    sub.add_argument("destination", type=Path)
    if command == "restore":
        sub.add_argument("current_ledger", type=Path)
args = parser.parse_args()
if args.command == "backup":
    backup(args.source, args.destination)
else:
    restore(args.source, args.destination, args.current_ledger)
