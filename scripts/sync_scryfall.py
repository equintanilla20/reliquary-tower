#!/usr/bin/env python3
"""Repeatable Scryfall -> PostgreSQL card sync pipeline for Reliquary Tower.

Streams Scryfall default_cards JSON (from a local file or fetched directly from
Scryfall's /bulk-data API), normalizes single- and multi-faced cards, and loads
them into PostgreSQL via COPY + ON CONFLICT (scryfall_id) DO UPDATE.

Examples:
    # Sync specific sets from a local Scryfall bulk JSON file:
    python3 scripts/sync_scryfall.py --file ./default-cards.json --sets tdm,dft,inr,fdn,dsk,blb

    # Fetch and sync the full English catalog into the default local Postgres:
    python3 scripts/sync_scryfall.py --fetch

    # Dry-run parse check without touching PostgreSQL:
    python3 scripts/sync_scryfall.py --file ./default-cards.json --dry-run
"""

from __future__ import annotations

import argparse
import csv
import gzip
import io
import json
import os
import sys
import time
import urllib.request
from typing import Any, BinaryIO, Iterable, Iterator, Optional, TextIO

SCRYFALL_BULK_API = "https://api.scryfall.com/bulk-data/default-cards"
USER_AGENT = "ReliquaryTowerSync/1.0 (https://github.com/equintanilla20/reliquary-tower)"
SCRYFALL_HEADERS = {
    "User-Agent": USER_AGENT,
    "Accept": "application/json;q=0.9,*/*;q=0.8",
}

EXCLUDED_LAYOUTS = frozenset({
    "token",
    "double_faced_token",
    "emblem",
    "art_series",
    "planar",
    "scheme",
    "vanguard",
    "augment",
    "host",
})

CARD_COLUMNS = (
    "scryfall_id",
    "card_name",
    "flavor_name",
    "collector_number",
    "card_rarity",
    "card_type",
    "mana_cost",
    "cmc",
    "card_colors",
    "card_color_identity",
    "card_set",
    "card_set_name",
    "card_keywords",
    "card_text",
    "legalities",
    "card_artist",
    "card_image_uri_small",
    "card_image_uri_normal",
    "card_image_uri_large",
    "card_image_uri_png",
    "card_image_uri_art_crop",
    "card_image_uri_border_crop",
)


def _join_unique(values: Iterable[str]) -> Optional[str]:
    seen: list[str] = []
    for val in values:
        if val and val not in seen:
            seen.append(val)
    return ",".join(seen) if seen else None


def _extract_image_uris(raw: dict[str, Any]) -> dict[str, str]:
    image_uris = raw.get("image_uris")
    if isinstance(image_uris, dict) and image_uris:
        return image_uris
    for face in raw.get("card_faces") or []:
        face_uris = face.get("image_uris")
        if isinstance(face_uris, dict) and face_uris:
            return face_uris
    return {}


def _extract_flavor_name(raw: dict[str, Any]) -> Optional[str]:
    flavor_name = raw.get("flavor_name")
    if isinstance(flavor_name, str) and flavor_name.strip():
        return flavor_name.strip()
    faces = raw.get("card_faces") or []
    face_flavors = [
        face.get("flavor_name", "").strip()
        for face in faces
        if isinstance(face.get("flavor_name"), str) and face.get("flavor_name", "").strip()
    ]
    return " // ".join(face_flavors) if face_flavors else None


def _extract_card_type(raw: dict[str, Any]) -> Optional[str]:
    type_line = raw.get("type_line")
    if type_line:
        return type_line
    faces = raw.get("card_faces") or []
    face_types = [face.get("type_line", "").strip() for face in faces if face.get("type_line")]
    return " // ".join(face_types) if face_types else None


def _extract_mana_cost(raw: dict[str, Any]) -> Optional[str]:
    mana_cost = raw.get("mana_cost")
    if isinstance(mana_cost, str) and mana_cost.strip():
        return mana_cost.strip()
    faces = raw.get("card_faces") or []
    face_costs = [
        face.get("mana_cost", "").strip()
        for face in faces
        if isinstance(face.get("mana_cost"), str) and face.get("mana_cost", "").strip()
    ]
    return " // ".join(face_costs) if face_costs else None


def _extract_card_text(raw: dict[str, Any]) -> Optional[str]:
    oracle_text = raw.get("oracle_text")
    if oracle_text is not None:
        return oracle_text
    faces = raw.get("card_faces") or []
    face_texts = [face.get("oracle_text", "") for face in faces if face.get("oracle_text") is not None]
    return "\n//\n".join(face_texts) if face_texts else None


def _extract_colors(raw: dict[str, Any]) -> Optional[str]:
    if "colors" in raw and raw["colors"] is not None:
        return _join_unique(raw["colors"])
    face_colors: list[str] = []
    for face in raw.get("card_faces") or []:
        face_colors.extend(face.get("colors") or [])
    return _join_unique(face_colors)


def should_include_card(
    raw: dict[str, Any],
    *,
    allowed_sets: Optional[set[str]] = None,
    include_tokens: bool = False,
    include_digital: bool = False,
) -> bool:
    if not raw.get("id") or not raw.get("name"):
        return False
    if raw.get("lang", "en") != "en":
        return False
    if not include_digital and raw.get("digital", False):
        return False
    if not include_tokens:
        if raw.get("layout") in EXCLUDED_LAYOUTS:
            return False
        if raw.get("set_type") in {"token", "memorabilia", "minigame"}:
            return False
    if allowed_sets is not None:
        card_set = (raw.get("set") or "").lower()
        if card_set not in allowed_sets:
            return False
    return True


def parse_card(raw: dict[str, Any]) -> tuple[Any, ...]:
    """Normalize a raw Scryfall card JSON object into a tuple matching CARD_COLUMNS."""
    image_uris = _extract_image_uris(raw)
    legalities = raw.get("legalities") or {}
    cmc_raw = raw.get("cmc")
    cmc = float(cmc_raw) if cmc_raw is not None else None

    return (
        raw["id"],
        raw["name"],
        _extract_flavor_name(raw),
        raw.get("collector_number"),
        raw.get("rarity"),
        _extract_card_type(raw),
        _extract_mana_cost(raw),
        cmc,
        _extract_colors(raw),
        _join_unique(raw.get("color_identity") or []),
        raw.get("set"),
        raw.get("set_name"),
        _join_unique(raw.get("keywords") or []),
        _extract_card_text(raw),
        json.dumps(legalities, separators=(",", ":")),
        raw.get("artist"),
        image_uris.get("small"),
        image_uris.get("normal"),
        image_uris.get("large"),
        image_uris.get("png"),
        image_uris.get("art_crop"),
        image_uris.get("border_crop"),
    )


def iter_parsed_cards(
    cards: Iterable[dict[str, Any]],
    *,
    allowed_sets: Optional[set[str]] = None,
    include_tokens: bool = False,
    include_digital: bool = False,
) -> Iterator[tuple[Any, ...]]:
    for raw in cards:
        if should_include_card(
            raw,
            allowed_sets=allowed_sets,
            include_tokens=include_tokens,
            include_digital=include_digital,
        ):
            yield parse_card(raw)


def rows_to_csv_chunk(rows: Iterable[tuple[Any, ...]]) -> str:
    """Serialize parsed card rows into PostgreSQL COPY CSV format (empty string -> NULL)."""
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    for row in rows:
        writer.writerow("" if v is None else v for v in row)
    return buf.getvalue()


def resolve_download_uri(meta: dict[str, Any]) -> str:
    uri = meta.get("jsonl_download_uri") or meta.get("download_uri")
    if not uri:
        raise RuntimeError(
            f"Scryfall bulk-data response missing download URI; available keys: {sorted(meta.keys())}"
        )
    return str(uri)


class _PrefixedBinaryStream(io.RawIOBase):
    """Prepends already-read header bytes back onto any binary stream with .read()."""

    def __init__(self, prefix: bytes, underlying: BinaryIO) -> None:
        self._prefix = prefix
        self._underlying = underlying

    def readable(self) -> bool:
        return True

    def readinto(self, b: bytearray | memoryview) -> int:
        if self._prefix:
            n = min(len(b), len(self._prefix))
            b[:n] = self._prefix[:n]
            self._prefix = self._prefix[n:]
            return n
        chunk = self._underlying.read(len(b))
        if not chunk:
            return 0
        n = len(chunk)
        b[:n] = chunk
        return n


def format_bytes(num_bytes: float) -> str:
    for unit in ("B", "KB", "MB", "GB"):
        if abs(num_bytes) < 1024.0 or unit == "GB":
            return f"{num_bytes:.1f} {unit}" if unit != "B" else f"{int(num_bytes)} B"
        num_bytes /= 1024.0
    return f"{num_bytes:.1f} GB"


def format_progress_bar(
    label: str,
    current: int,
    total: Optional[int],
    elapsed_seconds: float,
    *,
    unit: str = "bytes",
    width: int = 28,
) -> str:
    """Render a compact single-line terminal progress bar (stdlib-only)."""
    rate = current / elapsed_seconds if elapsed_seconds > 0 else 0.0
    if unit == "bytes":
        current_str = format_bytes(current)
        total_str = format_bytes(total) if total else None
        rate_str = f"{format_bytes(rate)}/s"
    else:
        current_str = f"{current:,} {unit}"
        total_str = f"{total:,} {unit}" if total else None
        rate_str = f"{int(rate):,}/s"

    if total and total > 0:
        ratio = min(1.0, max(0.0, current / total))
        filled = int(round(ratio * width))
        bar = "█" * filled + "░" * (width - filled)
        pct = ratio * 100.0
        return f"{label:<11} [{bar}] {pct:5.1f}% | {current_str} / {total_str} | {rate_str}"

    spinner = "|/-\\"[int(elapsed_seconds * 4) % 4]
    return f"{label:<11} [{spinner}] {current_str} | {rate_str}"


class _ProgressReporter:
    """Throttled single-line progress bar writer targeting stderr."""

    def __init__(
        self,
        label: str,
        total: Optional[int],
        *,
        unit: str = "bytes",
        enabled: bool = True,
        stream: Optional[TextIO] = None,
        min_interval: float = 0.1,
    ) -> None:
        self.label = label
        self.total = total
        self.unit = unit
        self.enabled = enabled
        self.stream = stream if stream is not None else sys.stderr
        self.min_interval = min_interval
        self.current = 0
        self.start_time = time.monotonic()
        self._last_render = 0.0
        self._rendered = False
        self._is_tty = bool(getattr(self.stream, "isatty", lambda: False)())

    def update(self, delta: int) -> None:
        self.current += delta
        if not self.enabled:
            return
        now = time.monotonic()
        if (now - self._last_render) < self.min_interval:
            return
        self._render(now)

    def _render(self, now: float) -> None:
        self._last_render = now
        elapsed = now - self.start_time
        line = format_progress_bar(
            self.label, self.current, self.total, elapsed, unit=self.unit
        )
        if self._is_tty:
            self.stream.write(f"\r\x1b[K{line}")
            self.stream.flush()
            self._rendered = True
        elif not self._rendered:
            self.stream.write(f"{line}\n")
            self.stream.flush()
            self._rendered = True

    def finish(self) -> None:
        if not self.enabled:
            return
        now = time.monotonic()
        elapsed = now - self.start_time
        line = format_progress_bar(
            self.label, self.current, self.total, elapsed, unit=self.unit
        )
        if self._is_tty:
            self.stream.write(f"\r\x1b[K{line} ({elapsed:.1f}s)\n")
        else:
            self.stream.write(f"{line} ({elapsed:.1f}s)\n")
        self.stream.flush()


class _ProgressBinaryStream:
    """Wraps a binary stream to report bytes read into a _ProgressReporter."""

    def __init__(self, underlying: BinaryIO, reporter: _ProgressReporter) -> None:
        self._underlying = underlying
        self._reporter = reporter

    def read(self, size: int = -1) -> bytes:
        chunk = self._underlying.read(size)
        if chunk:
            self._reporter.update(len(chunk))
        return chunk


def iter_cards_from_binary_stream(
    raw_stream: BinaryIO,
    *,
    progress: Optional[_ProgressReporter] = None,
) -> Iterator[dict[str, Any]]:
    """Stream Scryfall card objects from JSON array or JSONL, transparently handling gzip."""
    source: Any = _ProgressBinaryStream(raw_stream, progress) if progress else raw_stream
    magic = source.read(2)
    if not magic:
        if progress:
            progress.finish()
        return

    replayed = io.BufferedReader(_PrefixedBinaryStream(magic, source))
    stream: BinaryIO = gzip.GzipFile(fileobj=replayed, mode="rb") if magic == b"\x1f\x8b" else replayed

    text_stream = io.TextIOWrapper(stream, encoding="utf-8")
    first_line = ""
    for line in text_stream:
        stripped = line.strip()
        if stripped:
            first_line = stripped
            break

    if not first_line:
        if progress:
            progress.finish()
        return

    if first_line.startswith("["):
        rest = text_stream.read()
        if progress:
            progress.finish()
            print("Parsing JSON catalog...", file=sys.stderr, flush=True)
        data = json.loads(first_line + "\n" + rest)
        for item in data:
            yield item
    else:
        yield json.loads(first_line)
        for line in text_stream:
            stripped = line.strip()
            if stripped:
                yield json.loads(stripped)
        if progress:
            progress.finish()


def fetch_scryfall_bulk_cards(*, show_progress: bool = True) -> Iterator[dict[str, Any]]:
    req = urllib.request.Request(SCRYFALL_BULK_API, headers=SCRYFALL_HEADERS)
    with urllib.request.urlopen(req) as resp:
        meta = json.loads(resp.read().decode("utf-8"))
    download_uri = resolve_download_uri(meta)
    print(f"Streaming Scryfall bulk data from {download_uri} ...", file=sys.stderr)
    dl_req = urllib.request.Request(download_uri, headers=SCRYFALL_HEADERS)
    with urllib.request.urlopen(dl_req) as resp:
        content_length = resp.headers.get("Content-Length")
        total_bytes = int(content_length) if content_length and content_length.isdigit() else meta.get("size")
        reporter = _ProgressReporter("Downloading", total_bytes, unit="bytes", enabled=show_progress)
        yield from iter_cards_from_binary_stream(resp, progress=reporter)


def load_local_cards(file_path: str, *, show_progress: bool = True) -> Iterator[dict[str, Any]]:
    total_bytes = os.path.getsize(file_path)
    reporter = _ProgressReporter("Reading", total_bytes, unit="bytes", enabled=show_progress)
    with open(file_path, "rb") as f:
        yield from iter_cards_from_binary_stream(f, progress=reporter)


def sync_rows_to_postgres(
    database_url: str,
    rows: Iterable[tuple[Any, ...]],
    batch_size: int = 5000,
    *,
    show_progress: bool = True,
) -> int:
    try:
        import psycopg  # type: ignore[import-not-found]
    except ImportError as exc:
        raise RuntimeError(
            "psycopg is required to write to PostgreSQL. Install with: pip install -r scripts/requirements.txt"
        ) from exc

    columns_sql = ", ".join(CARD_COLUMNS)
    update_assignments = ", ".join(
        f"{col} = EXCLUDED.{col}" for col in CARD_COLUMNS if col != "scryfall_id"
    )

    total = 0
    stage_progress = _ProgressReporter("Staging", None, unit="cards", enabled=show_progress)
    with psycopg.connect(database_url) as conn:
        with conn.cursor() as cur:
            cur.execute("CREATE TEMP TABLE card_staging (LIKE card INCLUDING DEFAULTS) ON COMMIT DROP;")
            cur.execute("ALTER TABLE card_staging DROP COLUMN card_id;")

            copy_sql = f"COPY card_staging ({columns_sql}) FROM STDIN WITH (FORMAT csv, NULL '')"
            batch: list[tuple[Any, ...]] = []

            def flush(current_batch: list[tuple[Any, ...]]) -> None:
                if not current_batch:
                    return
                csv_data = rows_to_csv_chunk(current_batch)
                with cur.copy(copy_sql) as copy:
                    copy.write(csv_data)
                stage_progress.update(len(current_batch))

            for row in rows:
                batch.append(row)
                total += 1
                if len(batch) >= batch_size:
                    flush(batch)
                    batch.clear()
            flush(batch)
            stage_progress.finish()

            upsert_start = time.monotonic()
            if show_progress:
                print(
                    f"Upserting {total:,} cards into PostgreSQL...",
                    end=" ",
                    file=sys.stderr,
                    flush=True,
                )
            cur.execute(
                f"""
                INSERT INTO card ({columns_sql})
                SELECT {columns_sql} FROM card_staging
                ON CONFLICT (scryfall_id) DO UPDATE SET
                    {update_assignments};
                """
            )
            if show_progress:
                print(f"done ({time.monotonic() - upsert_start:.1f}s)", file=sys.stderr, flush=True)
        conn.commit()
    return total


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Sync Scryfall MTG card data into PostgreSQL.")
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--file", help="Path to a local Scryfall bulk JSON file (e.g. default-cards.json)")
    source.add_argument("--fetch", action="store_true", help="Download latest default-cards bulk JSON from Scryfall")
    parser.add_argument(
        "--database-url",
        default=os.environ.get("DATABASE_URL", "postgresql://postgres:postgres@localhost:8888/reliquary-tower-db"),
        help="PostgreSQL connection URL (defaults to DATABASE_URL env var or local Docker Postgres)",
    )
    parser.add_argument(
        "--sets",
        help="Optional comma-separated set codes to include (e.g. tdm,dft,inr,fdn,dsk,blb)",
    )
    parser.add_argument("--include-tokens", action="store_true", help="Include tokens, emblems, and art series")
    parser.add_argument("--include-digital", action="store_true", help="Include digital-only printings (Arena/MTGO)")
    parser.add_argument("--dry-run", action="store_true", help="Parse and count cards without writing to PostgreSQL")
    parser.add_argument("--no-progress", action="store_true", help="Disable terminal progress output")
    return parser


def main(argv: Optional[list[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    show_progress = not args.no_progress
    allowed_sets = (
        {s.strip().lower() for s in args.sets.split(",") if s.strip()} if args.sets else None
    )

    raw_cards = (
        fetch_scryfall_bulk_cards(show_progress=show_progress)
        if args.fetch
        else load_local_cards(args.file, show_progress=show_progress)
    )
    parsed = iter_parsed_cards(
        raw_cards,
        allowed_sets=allowed_sets,
        include_tokens=args.include_tokens,
        include_digital=args.include_digital,
    )

    if args.dry_run:
        count = sum(1 for _ in parsed)
        print(f"Dry run complete: {count} cards ready for sync.")
        return 0

    synced = sync_rows_to_postgres(args.database_url, parsed, show_progress=show_progress)
    print(f"Synced {synced} cards into PostgreSQL.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
