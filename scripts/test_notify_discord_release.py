import unittest

from scripts.notify_discord_release import (
    RELIQUARY_CYAN,
    build_discord_payload,
    format_changelog_bullets,
    is_valid_discord_webhook,
)


class NotifyDiscordReleaseTest(unittest.TestCase):
    def test_format_changelog_bullets_parses_github_pr_notes_cleanly(self) -> None:
        raw_notes = """## What's Changed
* feat(home): update homepage heading and add analytics by @equintanilla20 in https://github.com/equintanilla20/reliquary-tower/pull/106
* fix(import): resolve Secret Lair flavor names (#96) by @equintanilla20 in https://github.com/equintanilla20/reliquary-tower/pull/107
* feat(profile): card-art avatars (#109) by @equintanilla20 in https://github.com/equintanilla20/reliquary-tower/pull/109

## New Contributors
* @someone made their first contribution in https://github.com/equintanilla20/reliquary-tower/pull/1

**Full Changelog**: https://github.com/equintanilla20/reliquary-tower/compare/v0.1.0...v0.2.0
"""
        bullets = format_changelog_bullets(raw_notes)

        self.assertEqual(
            bullets,
            [
                "• Update homepage heading and add analytics ([#106](https://github.com/equintanilla20/reliquary-tower/pull/106))",
                "• Resolve Secret Lair flavor names (#96) ([#107](https://github.com/equintanilla20/reliquary-tower/pull/107))",
                "• Card-art avatars (#109) ([PR](https://github.com/equintanilla20/reliquary-tower/pull/109))",
            ],
        )

    def test_format_changelog_bullets_truncates_long_lists(self) -> None:
        raw_notes = "\n".join(
            f"* Change {i} by @dev in https://github.com/equintanilla20/reliquary-tower/pull/{i}"
            for i in range(1, 20)
        )
        bullets = format_changelog_bullets(raw_notes, max_items=15)

        self.assertEqual(len(bullets), 16)
        self.assertEqual(bullets[-1], "• *…and 4 more changes*")

    def test_build_discord_payload_uses_reliquary_cyan_and_links(self) -> None:
        payload = build_discord_payload(
            tag="v0.2.1",
            release_notes="* fix(collection): sync tab query param by @equintanilla20 in https://github.com/equintanilla20/reliquary-tower/pull/110",
            release_url="https://github.com/equintanilla20/reliquary-tower/releases/tag/v0.2.1",
            timestamp="2026-12-28T18:30:00Z",
        )

        self.assertEqual(payload["username"], "Reliquary Tower")
        embed = payload["embeds"][0]
        self.assertEqual(embed["title"], "Reliquary Tower v0.2.1 is live!")
        self.assertEqual(embed["color"], RELIQUARY_CYAN)
        self.assertIn("Sync tab query param", embed["description"])
        self.assertIn("[Open Reliquary Tower](https://www.reliquary-tower.com)", embed["description"])
        self.assertIn(
            "[Full Release Notes](https://github.com/equintanilla20/reliquary-tower/releases/tag/v0.2.1)",
            embed["description"],
        )

    def test_build_discord_payload_falls_back_when_notes_empty(self) -> None:
        payload = build_discord_payload(tag="v0.2.2", release_notes="")
        embed = payload["embeds"][0]
        self.assertIn("Maintenance, bug fixes, and stability improvements.", embed["description"])

    def test_is_valid_discord_webhook_checks_prefix(self) -> None:
        self.assertTrue(is_valid_discord_webhook("https://discord.com/api/webhooks/123/abc"))
        self.assertTrue(is_valid_discord_webhook("https://discordapp.com/api/webhooks/123/abc"))
        self.assertFalse(is_valid_discord_webhook("https://example.com/webhooks/123"))


if __name__ == "__main__":
    unittest.main()
