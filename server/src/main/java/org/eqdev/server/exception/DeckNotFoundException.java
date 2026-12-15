package org.eqdev.server.exception;

public class DeckNotFoundException extends ResourceNotFoundException {
    public DeckNotFoundException(String message) {
        super(message);
    }
}
