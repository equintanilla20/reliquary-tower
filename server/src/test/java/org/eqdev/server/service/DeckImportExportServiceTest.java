package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.eqdev.server.dto.response.DeckImportResultResponse;
import org.eqdev.server.exception.DeckAccessDeniedException;
import org.eqdev.server.exception.DeckNotFoundException;
import org.eqdev.server.model.AppUser;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckCard;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckZone;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.DeckRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class DeckImportExportServiceTest {

    @Mock
    private DeckRepository deckRepository;

    @Mock
    private CardRepository cardRepository;

    private DeckImportExportService service;

    private AppUser owner;
    private Deck deck;

    @BeforeEach
    void setUp() {
        service = new DeckImportExportService(deckRepository, cardRepository, new DeckListParser());

        owner = new AppUser();
        owner.setId(1L);
        owner.setUsername("builder");

        deck = new Deck();
        deck.setDeckId(10L);
        deck.setDeckName("Import Deck");
        deck.setFormat(DeckFormat.COMMANDER);
        deck.setUser(owner);
        deck.setDeckCards(new ArrayList<>());
    }

    @Test
    void importDeckList_PrefersExactSetFallsBackOnUnknownSetAndResolvesDfcFrontFace() {
        Card boltLea = buildCard(1L, "Lightning Bolt", "lea");
        Card boltFdn = buildCard(2L, "Lightning Bolt", "fdn");
        Card delver = buildCard(3L, "Delver of Secrets // Insectile Aberration", "isd");

        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));
        when(cardRepository.findByCardNamesIgnoreCase(anyCollection())).thenReturn(List.of(boltLea, boltFdn));
        when(cardRepository.findByFrontFaceNameIgnoreCase("Delver of Secrets")).thenReturn(List.of(delver));
        when(cardRepository.findByFrontFaceNameIgnoreCase("Totally Fake Card")).thenReturn(List.of());
        when(deckRepository.save(any(Deck.class))).thenReturn(deck);

        String text = """
            Deck
            2 Lightning Bolt (FDN) 192
            1 Lightning Bolt (XYZ)
            2 Delver of Secrets
            1 Totally Fake Card
            """;

        DeckImportResultResponse result = service.importDeckList(10L, text, false, 1L);

        assertEquals(5, result.importedCount());
        assertEquals(List.of("1 Totally Fake Card"), result.unmatchedLines());
        assertEquals(3, result.deck().cards().size());
        // (FDN) picked cardId 2
        assertTrue(result.deck().cards().stream().anyMatch(c -> c.cardId().equals(2L) && c.quantity() == 2));
        // Unknown set (XYZ) fell back to lowest cardId 1
        assertTrue(result.deck().cards().stream().anyMatch(c -> c.cardId().equals(1L) && c.quantity() == 1));
        // Front-face DFC fallback resolved Delver (cardId 3)
        assertTrue(result.deck().cards().stream().anyMatch(c -> c.cardId().equals(3L) && c.quantity() == 2));
    }

    @Test
    void importDeckList_ReplaceExistingTrueVsMerge_ShouldFlushClearOrIncrement() {
        Card bolt = buildCard(1L, "Lightning Bolt", "lea");
        Card solRing = buildCard(2L, "Sol Ring", "cmd");

        deck.getDeckCards().add(new DeckCard(deck, bolt, 2, DeckZone.MAINBOARD));
        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));
        when(cardRepository.findByCardNamesIgnoreCase(anyCollection())).thenReturn(List.of(bolt, solRing));
        when(deckRepository.save(any(Deck.class))).thenReturn(deck);

        // Merge mode increments Bolt from 2 -> 4
        DeckImportResultResponse merged = service.importDeckList(10L, "2 Lightning Bolt (LEA)", false, 1L);
        assertEquals(1, merged.deck().cards().size());
        assertEquals(4, merged.deck().cards().get(0).quantity());
        verify(deckRepository, never()).saveAndFlush(any());

        // Replace mode clears Bolt and replaces with Sol Ring
        DeckImportResultResponse replaced = service.importDeckList(10L, "1 Sol Ring (CMD)", true, 1L);
        assertEquals(1, replaced.deck().cards().size());
        assertEquals(2L, replaced.deck().cards().get(0).cardId());
        verify(deckRepository, times(1)).saveAndFlush(deck);
    }

    @Test
    void importDeckList_ResolvesSecretLairAndBoxTopperFlavorNamesAndExactCollectorNumbers() {
        Card sinister = buildCard(100L, "Endrek Sahr, Master Breeder", "sld");
        sinister.setFlavorName("Mister Sinister, Hubris Unbound");
        sinister.setCollectorNumber("1744");

        Card osgiliath = buildCard(101L, "Kor Haven", "ltc");
        osgiliath.setFlavorName("Osgiliath, Fallen Capital");
        osgiliath.setCollectorNumber("369");

        Card solSldA = buildCard(102L, "Sol Ring", "sld");
        solSldA.setCollectorNumber("1494");

        Card solSldB = buildCard(103L, "Sol Ring", "sld");
        solSldB.setCollectorNumber("1512");

        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));
        when(cardRepository.findByCardNamesIgnoreCase(anyCollection())).thenReturn(List.of(solSldA, solSldB));
        when(cardRepository.findByFlavorNamesIgnoreCase(anyCollection())).thenReturn(List.of(sinister, osgiliath));
        when(deckRepository.save(any(Deck.class))).thenReturn(deck);

        String text = """
            Deck
            1 Mister Sinister, Hubris Unbound (SLD) 1744 *F*
            1 Osgiliath, Fallen Capital (LTC) 369 [Land]
            1 Sol Ring (SLD) 1512†
            """;

        DeckImportResultResponse result = service.importDeckList(10L, text, false, 1L);

        assertEquals(3, result.importedCount());
        assertTrue(result.unmatchedLines().isEmpty());
        assertEquals(3, result.deck().cards().size());
        assertTrue(result.deck().cards().stream().anyMatch(c -> c.cardId().equals(100L)));
        assertTrue(result.deck().cards().stream().anyMatch(c -> c.cardId().equals(101L)));
        // Exact collector number (1512† normalized -> 1512) picked cardId 103 instead of lower cardId 102
        assertTrue(result.deck().cards().stream().anyMatch(c -> c.cardId().equals(103L)));
    }

    @Test
    void importDeckList_NonOwner_ShouldThrowDeckAccessDeniedException() {
        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));

        assertThrows(DeckAccessDeniedException.class, () ->
            service.importDeckList(10L, "4 Lightning Bolt", false, 999L)
        );
        verify(deckRepository, never()).save(any());
    }

    @Test
    void exportDeckList_ShouldFormatNonEmptyZonesWithSetCodesInCanonicalOrder() {
        Card commander = buildCard(1L, "Giada, Font of Hope", "fdn");
        Card solRing = buildCard(2L, "Sol Ring", "cmd");
        Card plains = buildCard(3L, "Plains", null);
        Card maybe = buildCard(4L, "Smothering Tithe", "rna");

        deck.getDeckCards().add(new DeckCard(deck, maybe, 1, DeckZone.MAYBEBOARD));
        deck.getDeckCards().add(new DeckCard(deck, solRing, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, plains, 35, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, commander, 1, DeckZone.COMMANDER));

        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));

        String exported = service.exportDeckList(10L);

        String expected = """
            Commander
            1 Giada, Font of Hope (FDN)

            Deck
            35 Plains
            1 Sol Ring (CMD)

            Maybeboard
            1 Smothering Tithe (RNA)""";
        assertEquals(expected, exported);
    }

    @Test
    void exportDeckList_MissingDeck_ShouldThrowDeckNotFoundException() {
        when(deckRepository.findWithCardsByDeckId(999L)).thenReturn(Optional.empty());

        assertThrows(DeckNotFoundException.class, () -> service.exportDeckList(999L));
    }

    @Test
    void exportDeckList_PrivateDeck_ShouldRejectNonOwnerAndAllowOwner() {
        deck.setVisibility(org.eqdev.server.model.DeckVisibility.PRIVATE);
        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));

        assertThrows(DeckNotFoundException.class, () -> service.exportDeckList(10L, null, false));
        assertThrows(DeckNotFoundException.class, () -> service.exportDeckList(10L, 2L, false));
        assertEquals("", service.exportDeckList(10L, 1L, false));
    }

    private Card buildCard(Long id, String name, String set) {
        Card card = new Card();
        card.setCardId(id);
        card.setCardName(name);
        card.setCardSet(set);
        return card;
    }
}
