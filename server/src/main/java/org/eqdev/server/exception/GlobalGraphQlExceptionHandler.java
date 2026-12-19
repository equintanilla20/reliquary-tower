package org.eqdev.server.exception;

import java.util.stream.Collectors;

import org.springframework.graphql.execution.DataFetcherExceptionResolverAdapter;
import org.springframework.graphql.execution.ErrorType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import graphql.GraphQLError;
import graphql.GraphqlErrorBuilder;
import graphql.schema.DataFetchingEnvironment;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;

@Component
@Slf4j
public class GlobalGraphQlExceptionHandler extends DataFetcherExceptionResolverAdapter {

    public GlobalGraphQlExceptionHandler() {
        setThreadLocalContextAware(true);
    }

    @Override
    protected GraphQLError resolveToSingleError(Throwable ex, DataFetchingEnvironment env) {
        if (ex instanceof ResourceNotFoundException notFound) {
            log.debug("Resource not found at {}: {}", env.getExecutionStepInfo().getPath(), notFound.getMessage());
            return GraphqlErrorBuilder.newError(env)
                .errorType(ErrorType.NOT_FOUND)
                .message(notFound.getMessage())
                .build();
        }
        if (ex instanceof InvalidCredentialsException invalidCreds) {
            log.warn("Authentication failed at {}: {}", env.getExecutionStepInfo().getPath(), invalidCreds.getMessage());
            return GraphqlErrorBuilder.newError(env)
                .errorType(ErrorType.UNAUTHORIZED)
                .message(invalidCreds.getMessage())
                .build();
        }
        if (ex instanceof AuthenticationException authEx) {
            log.warn("Unauthenticated request at {}: {}", env.getExecutionStepInfo().getPath(), authEx.getMessage());
            return GraphqlErrorBuilder.newError(env)
                .errorType(ErrorType.UNAUTHORIZED)
                .message("Authentication required")
                .build();
        }
        if (ex instanceof AccessDeniedException accessDenied) {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            boolean isAnonymous = auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken;
            if (isAnonymous) {
                log.warn("Unauthenticated access attempt at {}", env.getExecutionStepInfo().getPath());
                return GraphqlErrorBuilder.newError(env)
                    .errorType(ErrorType.UNAUTHORIZED)
                    .message("Authentication required")
                    .build();
            }
            log.warn("Access denied at {}: {}", env.getExecutionStepInfo().getPath(), accessDenied.getMessage());
            return GraphqlErrorBuilder.newError(env)
                .errorType(ErrorType.FORBIDDEN)
                .message("Access denied")
                .build();
        }
        if (ex instanceof DeckAccessDeniedException deckDenied) {
            log.warn("Access denied at {}: {}", env.getExecutionStepInfo().getPath(), deckDenied.getMessage());
            return GraphqlErrorBuilder.newError(env)
                .errorType(ErrorType.FORBIDDEN)
                .message(deckDenied.getMessage())
                .build();
        }
        if (ex instanceof DuplicateResourceException dup) {
            log.warn("Duplicate resource at {}: {}", env.getExecutionStepInfo().getPath(), dup.getMessage());
            return GraphqlErrorBuilder.newError(env)
                .errorType(ErrorType.BAD_REQUEST)
                .message(dup.getMessage())
                .build();
        }
        if (ex instanceof ConstraintViolationException validationEx) {
            String message = validationEx.getConstraintViolations().stream()
                .map(v -> v.getPropertyPath() + ": " + v.getMessage())
                .sorted()
                .collect(Collectors.joining("; "));
            log.debug("Validation failed at {}: {}", env.getExecutionStepInfo().getPath(), message);
            return GraphqlErrorBuilder.newError(env)
                .errorType(ErrorType.BAD_REQUEST)
                .message(message)
                .build();
        }
        if (ex instanceof IllegalArgumentException illegalArg) {
            log.warn("Invalid argument at {}: {}", env.getExecutionStepInfo().getPath(), illegalArg.getMessage());
            return GraphqlErrorBuilder.newError(env)
                .errorType(ErrorType.BAD_REQUEST)
                .message(illegalArg.getMessage())
                .build();
        }
        log.error("Unexpected error at {}", env.getExecutionStepInfo().getPath(), ex);
        return GraphqlErrorBuilder.newError(env)
            .errorType(ErrorType.INTERNAL_ERROR)
            .message("An unexpected error occurred")
            .build();
    }
}
