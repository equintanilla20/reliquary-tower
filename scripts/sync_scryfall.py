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
import urllib.request
from typing import Any, BinaryIO, Iterable, Iterator, Optional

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


def iter_cards_from_binary_stream(raw_stream: BinaryIO) -> Iterator[dict[str, Any]]:
    """Stream Scryfall card objects from JSON array or JSONL, transparently handling gzip."""
    magic = raw_stream.read(2)
    if not magic:
        return

    replayed = io.BufferedReader(_PrefixedBinaryStream(magic, raw_stream))
    stream: BinaryIO = gzip.GzipFile(fileobj=replayed, mode="rb") if magic == b"\x1f\x8b" else replayed

    text_stream = io.TextIOWrapper(stream, encoding="utf-8")
    first_line = ""
    for line in text_stream:
        stripped = line.strip()
        if stripped:
            first_line = stripped
            break

    if not first_line:
        return

    if first_line.startswith("["):
        rest = text_stream.read()
        data = json.loads(first_line + "\n" + rest)
        for item in data:
            yield item
    else:
        yield json.loads(first_line)
        for line in text_stream:
            stripped = line.strip()
            if stripped:
                yield json.loads(stripped)


def fetch_scryfall_bulk_cards() -> Iterator[dict[str, Any]]:
    req = urllib.request.Request(SCRYFALL_BULK_API, headers=SCRYFALL_HEADERS)
    with urllib.request.urlopen(req) as resp:
        meta = json.loads(resp.read().decode("utf-8"))
    download_uri = resolve_download_uri(meta)
    print(f"Streaming Scryfall bulk data from {download_uri} ...", file=sys.stderr)
    dl_req = urllib.request.Request(download_uri, headers=SCRYFALL_HEADERS)
    with urllib.request.urlopen(dl_req) as resp:
        yield from iter_cards_from_binary_stream(resp)


def load_local_cards(file_path: str) -> Iterator[dict[str, Any]]:
    with open(file_path, "rb") as f:
        yield from iter_cards_from_binary_stream(f)


def sync_rows_to_postgres(database_url: str, rows: Iterable[tuple[Any, ...]], batch_size: int = 5000) -> int:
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

            for row in rows:
                batch.append(row)
                total += 1
                if len(batch) >= batch_size:
                    flush(batch)
                    batch.clear()
            flush(batch)

            cur.execute(
                f"""
                INSERT INTO card ({columns_sql})
                SELECT {columns_sql} FROM card_staging
                ON CONFLICT (scryfall_id) DO UPDATE SET
                    {update_assignments};
                """
            )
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
    return parser


def main(argv: Optional[list[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    allowed_sets = (
        {s.strip().lower() for s in args.sets.split(",") if s.strip()} if args.sets else None
    )

    raw_cards = fetch_scryfall_bulk_cards() if args.fetch else load_local_cards(args.file)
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

    synced = sync_rows_to_postgres(args.database_url, parsed)
    print(f"Synced {synced} cards into PostgreSQL.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
