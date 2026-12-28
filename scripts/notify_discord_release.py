#!/usr/bin/env python3
"""Create a GitHub Release with auto-generated PR notes and post a concise
changelog embed to a Discord channel via Webhook.

Uses only the Python standard library so it runs anywhere with zero installs.

Environment variables (can also be passed via CLI flags):
    GITHUB_TOKEN                  GitHub token with `contents: write` permission
    DISCORD_RELEASE_WEBHOOK_URL   Discord channel Webhook URL (optional; skips Discord if unset)

Examples:
    # Preview the formatted Discord payload locally without sending:
    python3 scripts/notify_discord_release.py --tag v0.2.1 --repo equintanilla20/reliquary-tower --dry-run

    # Create GitHub Release + notify Discord (used by .github/workflows/release.yml):
    python3 scripts/notify_discord_release.py --tag v0.2.1 --repo equintanilla20/reliquary-tower
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from typing import Any, Optional

USER_AGENT = "ReliquaryTowerRelease/1.0 (https://www.reliquary-tower.com)"
RELIQUARY_CYAN = 0x73FFFE
DEFAULT_SITE_URL = "https://www.reliquary-tower.com"
MAX_EMBED_DESCRIPTION = 3800

ALLOWED_DISCORD_PREFIXES = (
    "https://discord.com/api/webhooks/",
    "https://discordapp.com/api/webhooks/",
    "https://ptb.discord.com/api/webhooks/",
    "https://canary.discord.com/api/webhooks/",
)

PR_LINE_RE = re.compile(
    r"^\*\s+(?P<title>.+?)\s+by\s+@\S+\s+in\s+(?P<url>https://github\.com/[^/\s]+/[^/\s]+/pull/(?P<number>\d+))\s*$"
)
CONVENTIONAL_PREFIX_RE = re.compile(
    r"^(?:feat|fix|chore|refactor|perf|docs|test|ci|build|style)(?:\([^)]+\))?!?:\s*",
    re.IGNORECASE,
)


def is_valid_discord_webhook(url: str) -> bool:
    return any(url.startswith(prefix) for prefix in ALLOWED_DISCORD_PREFIXES)


def clean_changelog_title(title: str) -> str:
    """Strip conventional-commit prefixes and capitalize the leading letter for readable Discord notes."""
    cleaned = CONVENTIONAL_PREFIX_RE.sub("", title.strip()).strip()
    if not cleaned:
        return title.strip()
    return cleaned[0].upper() + cleaned[1:]


def format_changelog_bullets(release_notes: str, max_items: int = 15) -> list[str]:
    """Extract concise, Discord-friendly bullet items from GitHub's generated release notes."""
    bullets: list[str] = []
    in_new_contributors = False

    for raw_line in release_notes.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith("## "):
            in_new_contributors = "new contributors" in line.lower()
            continue
        if in_new_contributors:
            continue
        if line.startswith("**Full Changelog**"):
            continue

        match = PR_LINE_RE.match(line)
        if match:
            title = clean_changelog_title(match.group("title"))
            url = match.group("url")
            number = match.group("number")
            if f"#{number}" in title:
                bullets.append(f"• {title} ([PR]({url}))")
            else:
                bullets.append(f"• {title} ([#{number}]({url}))")
        elif line.startswith(("* ", "- ")):
            bullets.append(f"• {clean_changelog_title(line[2:])}")

    if len(bullets) > max_items:
        remaining = len(bullets) - max_items
        bullets = bullets[:max_items] + [
            f"• *…and {remaining} more {'change' if remaining == 1 else 'changes'}*"
        ]

    return bullets


def build_discord_payload(
    tag: str,
    release_notes: str,
    release_url: Optional[str] = None,
    site_url: str = DEFAULT_SITE_URL,
    timestamp: Optional[str] = None,
) -> dict[str, Any]:
    """Build a cyberpunk-styled Discord webhook embed payload."""
    bullets = format_changelog_bullets(release_notes)
    if bullets:
        changelog_text = "\n".join(bullets)
    else:
        changelog_text = "• Maintenance, bug fixes, and stability improvements."

    footer_links = [f"[Open Reliquary Tower]({site_url})"]
    if release_url:
        footer_links.append(f"[Full Release Notes]({release_url})")
    links_line = " · ".join(footer_links)

    max_body_len = MAX_EMBED_DESCRIPTION - len(links_line) - 10
    if len(changelog_text) > max_body_len:
        changelog_text = changelog_text[: max(0, max_body_len - 1)].rstrip() + "…"

    description = f"{changelog_text}\n\n{links_line}"
    iso_timestamp = timestamp or datetime.datetime.now(datetime.timezone.utc).strftime(
        "%Y-%m-%dT%H:%M:%SZ"
    )

    return {
        "username": "Reliquary Tower",
        "embeds": [
            {
                "title": f"Reliquary Tower {tag} is live!",
                "url": site_url,
                "description": description,
                "color": RELIQUARY_CYAN,
                "footer": {
                    "text": f"Release {tag} · reliquary-tower.com",
                },
                "timestamp": iso_timestamp,
            }
        ],
    }


def github_api_request(
    method: str,
    url: str,
    token: str,
    payload: Optional[dict[str, Any]] = None,
) -> tuple[int, dict[str, Any]]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": USER_AGENT,
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = resp.read().decode("utf-8")
            return resp.status, json.loads(body) if body else {}
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(body) if body else {}
        except json.JSONDecodeError:
            parsed = {"message": body}
        return exc.code, parsed


def ensure_github_release(repo: str, tag: str, token: str) -> tuple[str, str]:
    """Create (or fetch if already present) a GitHub Release with auto-generated PR notes.

    Returns `(release_html_url, release_body)`.
    """
    create_url = f"https://api.github.com/repos/{repo}/releases"
    status, data = github_api_request(
        "POST",
        create_url,
        token,
        payload={
            "tag_name": tag,
            "name": f"Reliquary Tower {tag}",
            "generate_release_notes": True,
            "draft": False,
            "prerelease": "-" in tag,
        },
    )
    if status in (200, 201):
        print(f"Created GitHub Release for {tag}: {data.get('html_url')}")
        return str(data.get("html_url") or ""), str(data.get("body") or "")

    # 422 "already_exists" -> fetch existing release idempotently
    if status == 422:
        get_url = f"https://api.github.com/repos/{repo}/releases/tags/{tag}"
        get_status, existing = github_api_request("GET", get_url, token)
        if get_status == 200:
            print(f"Using existing GitHub Release for {tag}: {existing.get('html_url')}")
            return str(existing.get("html_url") or ""), str(existing.get("body") or "")

    raise RuntimeError(
        f"Failed to create GitHub Release for {tag} (HTTP {status}): {data.get('message', data)}"
    )


def fallback_git_log_notes(tag: str) -> str:
    """Fallback changelog from local git history when running locally without GITHUB_TOKEN."""
    try:
        prev_tag = subprocess.check_output(
            ["git", "describe", "--tags", "--abbrev=0", f"{tag}^"],
            stderr=subprocess.DEVNULL,
            text=True,
        ).strip()
        rev_range = f"{prev_tag}..{tag}"
    except subprocess.CalledProcessError:
        rev_range = f"{tag}~10..{tag}"

    try:
        output = subprocess.check_output(
            ["git", "log", rev_range, "--no-merges", "--pretty=format:* %s"],
            stderr=subprocess.DEVNULL,
            text=True,
        ).strip()
        return output
    except subprocess.CalledProcessError:
        return ""


def post_discord_webhook(webhook_url: str, payload: dict[str, Any]) -> None:
    if not is_valid_discord_webhook(webhook_url):
        raise ValueError(
            "DISCORD_RELEASE_WEBHOOK_URL does not look like a valid Discord webhook URL."
        )

    req = urllib.request.Request(
        webhook_url,
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={
            "Content-Type": "application/json",
            "User-Agent": USER_AGENT,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            if resp.status not in (200, 204):
                raise RuntimeError(f"Discord webhook returned unexpected HTTP {resp.status}")
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Discord webhook failed (HTTP {exc.code}): {body}") from exc


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Create GitHub Release with auto-generated notes and post a Discord changelog embed."
    )
    parser.add_argument("--tag", required=True, help="Release tag name (e.g. v0.2.1)")
    parser.add_argument(
        "--repo",
        default=os.environ.get("GITHUB_REPOSITORY", "equintanilla20/reliquary-tower"),
        help="GitHub owner/repo (default: GITHUB_REPOSITORY)",
    )
    parser.add_argument(
        "--site-url",
        default=DEFAULT_SITE_URL,
        help=f"Live application URL (default: {DEFAULT_SITE_URL})",
    )
    parser.add_argument(
        "--skip-github-release",
        action="store_true",
        help="Skip creating a GitHub Release and use local git log notes instead",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print the Discord webhook JSON payload without sending anything",
    )
    return parser


def main(argv: Optional[list[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    github_token = os.environ.get("GITHUB_TOKEN", "").strip()
    webhook_url = os.environ.get("DISCORD_RELEASE_WEBHOOK_URL", "").strip()

    release_url: Optional[str] = f"https://github.com/{args.repo}/releases/tag/{args.tag}"
    if args.dry_run or args.skip_github_release or not github_token:
        release_notes = fallback_git_log_notes(args.tag)
    else:
        release_url, release_notes = ensure_github_release(args.repo, args.tag, github_token)

    payload = build_discord_payload(
        tag=args.tag,
        release_notes=release_notes,
        release_url=release_url,
        site_url=args.site_url,
    )

    if args.dry_run:
        print(json.dumps(payload, indent=2))
        return 0

    if not webhook_url:
        print("DISCORD_RELEASE_WEBHOOK_URL is not set; skipping Discord release notification.")
        return 0

    post_discord_webhook(webhook_url, payload)
    print(f"Posted Discord release changelog for {args.tag}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
