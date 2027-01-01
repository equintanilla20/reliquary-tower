import gzip
import io
import json
import unittest

from scripts.sync_scryfall import (
    CARD_COLUMNS,
    SCRYFALL_HEADERS,
    _ProgressReporter,
    format_progress_bar,
    iter_cards_from_binary_stream,
    iter_parsed_cards,
    parse_card,
    resolve_download_uri,
    rows_to_csv_chunk,
    should_include_card,
)


def to_dict(row):
    return dict(zip(CARD_COLUMNS, row))


class SyncScryfallTests(unittest.TestCase):

    def test_parse_standard_single_faced_card(self):
        raw = {
            "id": "0200a8c5-3293-48d0-a523-ba148680f588",
            "name": "Dragonback Lancer",
            "lang": "en",
            "layout": "normal",
            "rarity": "common",
            "type_line": "Creature — Human Soldier",
            "cmc": 4.0,
            "colors": ["W"],
            "color_identity": ["W"],
            "set": "tdm",
            "set_name": "Tarkir: Dragonstorm",
            "keywords": ["Flying", "Mobilize"],
            "oracle_text": "Flying\nMobilize 1",
            "legalities": {"standard": "legal", "commander": "legal"},
            "artist": "Diego Gisbert",
            "image_uris": {
                "small": "https://cards.scryfall.io/small/1.jpg",
                "normal": "https://cards.scryfall.io/normal/1.jpg",
                "large": "https://cards.scryfall.io/large/1.jpg",
                "png": "https://cards.scryfall.io/png/1.png",
                "art_crop": "https://cards.scryfall.io/art_crop/1.jpg",
                "border_crop": "https://cards.scryfall.io/border_crop/1.jpg",
            },
        }

        parsed = to_dict(parse_card(raw))
        self.assertEqual(parsed["scryfall_id"], "0200a8c5-3293-48d0-a523-ba148680f588")
        self.assertEqual(parsed["card_name"], "Dragonback Lancer")
        self.assertEqual(parsed["card_colors"], "W")
        self.assertEqual(parsed["card_keywords"], "Flying,Mobilize")
        self.assertEqual(parsed["card_text"], "Flying\nMobilize 1")
        self.assertEqual(json.loads(parsed["legalities"]), {"standard": "legal", "commander": "legal"})
        self.assertEqual(parsed["card_image_uri_png"], "https://cards.scryfall.io/png/1.png")

    def test_parse_multi_faced_card_falls_back_to_faces_for_text_colors_and_images(self):
        raw = {
            "id": "11111111-2222-3333-4444-555555555555",
            "name": "Delver of Secrets // Insectile Aberration",
            "lang": "en",
            "layout": "transform",
            "rarity": "common",
            "cmc": 1.0,
            "color_identity": ["U"],
            "set": "isd",
            "set_name": "Innistrad",
            "keywords": ["Transform", "Flying"],
            "legalities": {"legacy": "legal", "commander": "legal"},
            "artist": "Nils Hamm",
            "card_faces": [
                {
                    "name": "Delver of Secrets",
                    "type_line": "Creature — Human Wizard",
                    "oracle_text": "At the beginning of your upkeep, look at the top card of your library.",
                    "colors": ["U"],
                    "image_uris": {
                        "small": "https://cards.scryfall.io/small/front.jpg",
                        "normal": "https://cards.scryfall.io/normal/front.jpg",
                        "png": "https://cards.scryfall.io/png/front.png",
                    },
                },
                {
                    "name": "Insectile Aberration",
                    "type_line": "Creature — Human Insect",
                    "oracle_text": "Flying",
                    "colors": ["U"],
                    "image_uris": {
                        "small": "https://cards.scryfall.io/small/back.jpg",
                    },
                },
            ],
        }

        parsed = to_dict(parse_card(raw))
        self.assertEqual(parsed["card_type"], "Creature — Human Wizard // Creature — Human Insect")
        self.assertIn("upkeep", parsed["card_text"])
        self.assertIn("//", parsed["card_text"])
        self.assertIn("Flying", parsed["card_text"])
        self.assertEqual(parsed["card_colors"], "U")
        self.assertEqual(parsed["card_image_uri_normal"], "https://cards.scryfall.io/normal/front.jpg")
        self.assertEqual(parsed["card_image_uri_png"], "https://cards.scryfall.io/png/front.png")

    def test_filters_out_tokens_digital_and_non_matching_sets(self):
        playable = {"id": "1", "name": "Sol Ring", "lang": "en", "layout": "normal", "set": "cmd"}
        token = {"id": "2", "name": "Soldier", "lang": "en", "layout": "token", "set": "cmd"}
        digital = {"id": "3", "name": "Alchemy Card", "lang": "en", "layout": "normal", "set": "cmd", "digital": True}
        wrong_set = {"id": "4", "name": "Bolt", "lang": "en", "layout": "normal", "set": "lea"}

        self.assertFalse(should_include_card(token))
        self.assertFalse(should_include_card(digital))

        rows = list(iter_parsed_cards([playable, token, digital, wrong_set], allowed_sets={"cmd"}))
        self.assertEqual(len(rows), 1)
        self.assertEqual(to_dict(rows[0])["card_name"], "Sol Ring")

    def test_csv_chunk_serializes_none_as_empty_and_preserves_newlines(self):
        raw = {
            "id": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
            "name": "Sol Ring",
            "lang": "en",
            "layout": "normal",
            "cmc": 1.0,
            "colors": [],
            "color_identity": [],
            "oracle_text": "Line 1\nLine 2",
            "legalities": {"commander": "legal"},
        }
        csv_text = rows_to_csv_chunk([parse_card(raw)])
        self.assertIn("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", csv_text)
        self.assertIn('"Line 1\nLine 2"', csv_text)
        self.assertIn('"{""commander"":""legal""}"', csv_text)

    def test_scryfall_headers_include_required_user_agent_and_accept(self):
        self.assertTrue(SCRYFALL_HEADERS.get("User-Agent"))
        self.assertIn("application/json", SCRYFALL_HEADERS.get("Accept", ""))

    def test_resolve_download_uri_prefers_jsonl_and_falls_back_to_download_uri(self):
        self.assertEqual(
            resolve_download_uri({"jsonl_download_uri": "https://data.scryfall.io/a.jsonl.gz"}),
            "https://data.scryfall.io/a.jsonl.gz",
        )
        self.assertEqual(
            resolve_download_uri({"download_uri": "https://data.scryfall.io/a.json"}),
            "https://data.scryfall.io/a.json",
        )
        with self.assertRaises(RuntimeError):
            resolve_download_uri({"object": "bulk_data"})

    def test_iter_cards_from_binary_stream_handles_gzipped_jsonl_and_json_array(self):
        jsonl_bytes = b'{"id":"1","name":"Sol Ring"}\n{"id":"2","name":"Lightning Bolt"}\n'
        gz_jsonl = gzip.compress(jsonl_bytes)
        cards_from_gz = list(iter_cards_from_binary_stream(io.BytesIO(gz_jsonl)))
        self.assertEqual([c["name"] for c in cards_from_gz], ["Sol Ring", "Lightning Bolt"])

        json_array = b'[{"id":"1","name":"Plains"},{"id":"2","name":"Island"}]'
        cards_from_array = list(iter_cards_from_binary_stream(io.BytesIO(json_array)))
        self.assertEqual([c["name"] for c in cards_from_array], ["Plains", "Island"])

    def test_parse_flavor_name_and_collector_number_for_reskins(self):
        mister_sinister = {
            "id": "11111111-1111-1111-1111-111111111111",
            "name": "Endrek Sahr, Master Breeder",
            "flavor_name": "Mister Sinister, Hubris Unbound",
            "collector_number": "1744",
            "lang": "en",
            "layout": "normal",
            "set": "sld",
            "set_name": "Secret Lair Drop",
        }
        osgiliath = {
            "id": "22222222-2222-2222-2222-222222222222",
            "name": "Kor Haven",
            "flavor_name": "Osgiliath, Fallen Capital",
            "collector_number": "369",
            "lang": "en",
            "layout": "normal",
            "set": "ltc",
            "set_name": "Tales of Middle-earth Commander",
        }
        dfc_reskin = {
            "id": "33333333-3333-3333-3333-333333333333",
            "name": "Front Oracle // Back Oracle",
            "collector_number": "999",
            "lang": "en",
            "layout": "transform",
            "set": "sld",
            "card_faces": [
                {"name": "Front Oracle", "flavor_name": "Front Flavor"},
                {"name": "Back Oracle", "flavor_name": "Back Flavor"},
            ],
        }

        parsed_sinister = to_dict(parse_card(mister_sinister))
        self.assertEqual(parsed_sinister["card_name"], "Endrek Sahr, Master Breeder")
        self.assertEqual(parsed_sinister["flavor_name"], "Mister Sinister, Hubris Unbound")
        self.assertEqual(parsed_sinister["collector_number"], "1744")

        parsed_osgiliath = to_dict(parse_card(osgiliath))
        self.assertEqual(parsed_osgiliath["card_name"], "Kor Haven")
        self.assertEqual(parsed_osgiliath["flavor_name"], "Osgiliath, Fallen Capital")
        self.assertEqual(parsed_osgiliath["collector_number"], "369")

        parsed_dfc = to_dict(parse_card(dfc_reskin))
        self.assertEqual(parsed_dfc["flavor_name"], "Front Flavor // Back Flavor")
        self.assertEqual(parsed_dfc["collector_number"], "999")

    def test_parse_mana_cost_for_normal_split_dfc_and_lands(self):
        normal_spell = {
            "id": "44444444-4444-4444-4444-444444444444",
            "name": "Atraxa, Grand Unifier",
            "mana_cost": "{3}{G}{W}{U}{B}",
            "cmc": 7,
            "lang": "en",
            "layout": "normal",
            "set": "one",
        }
        split_card = {
            "id": "55555555-5555-5555-5555-555555555555",
            "name": "Fire // Ice",
            "mana_cost": "{1}{R} // {1}{U}",
            "cmc": 4,
            "lang": "en",
            "layout": "split",
            "set": "mh2",
        }
        mdfc_card = {
            "id": "66666666-6666-6666-6666-666666666666",
            "name": "Valki, God of Lies // Tibalt, Cosmic Impostor",
            "cmc": 2,
            "lang": "en",
            "layout": "modal_dfc",
            "set": "khm",
            "card_faces": [
                {"name": "Valki, God of Lies", "mana_cost": "{1}{B}"},
                {"name": "Tibalt, Cosmic Impostor", "mana_cost": "{5}{B}{R}"},
            ],
        }
        basic_land = {
            "id": "77777777-7777-7777-7777-777777777777",
            "name": "Plains",
            "mana_cost": "",
            "cmc": 0,
            "lang": "en",
            "layout": "normal",
            "set": "fdn",
        }

        self.assertEqual(to_dict(parse_card(normal_spell))["mana_cost"], "{3}{G}{W}{U}{B}")
        self.assertEqual(to_dict(parse_card(split_card))["mana_cost"], "{1}{R} // {1}{U}")
        self.assertEqual(to_dict(parse_card(mdfc_card))["mana_cost"], "{1}{B} // {5}{B}{R}")
        self.assertIsNone(to_dict(parse_card(basic_land))["mana_cost"])

    def test_progress_bar_formatting_and_stream_tracking(self):
        bar = format_progress_bar("Downloading", 5 * 1024 * 1024, 10 * 1024 * 1024, 2.0, unit="bytes", width=10)
        self.assertIn("[█████░░░░░]", bar)
        self.assertIn("50.0%", bar)
        self.assertIn("5.0 MB / 10.0 MB", bar)

        indeterminate = format_progress_bar("Staging", 15000, None, 3.0, unit="cards")
        self.assertIn("15,000 cards", indeterminate)
        self.assertIn("5,000/s", indeterminate)

        payload = b'[{"name": "Plains"}, {"name": "Island"}]'
        stderr_buf = io.StringIO()
        reporter = _ProgressReporter("Reading", len(payload), stream=stderr_buf, min_interval=0.0)
        cards = list(iter_cards_from_binary_stream(io.BytesIO(payload), progress=reporter))
        self.assertEqual([c["name"] for c in cards], ["Plains", "Island"])
        self.assertEqual(reporter.current, len(payload))
        self.assertIn("100.0%", stderr_buf.getvalue())


if __name__ == "__main__":
    unittest.main()
