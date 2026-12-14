package org.eqdev.server;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.graphql.autoconfigure.GraphQlSourceBuilderCustomizer;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.graphql.execution.SchemaReport;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
@Import(ServerApplicationTests.SchemaInspectionTestConfig.class)
class ServerApplicationTests {

    @TestConfiguration
    static class SchemaInspectionTestConfig {
        @Bean
        AtomicReference<SchemaReport> schemaReportRef() {
            return new AtomicReference<>();
        }

        @Bean
        GraphQlSourceBuilderCustomizer schemaInspectionCustomizer(AtomicReference<SchemaReport> schemaReportRef) {
            return builder -> builder.inspectSchemaMappings(schemaReportRef::set);
        }
    }

    @Autowired
    private AtomicReference<SchemaReport> schemaReportRef;

    @Test
    void contextLoadsAndGraphQlSchemaHasNoUnmappedFields() {
        SchemaReport report = schemaReportRef.get();
        assertNotNull(report, "GraphQL schema inspection report should be populated");
        assertTrue(report.unmappedFields().isEmpty(), () -> "Unmapped fields: " + report.unmappedFields());
        assertTrue(report.unmappedRegistrations().isEmpty(), () -> "Unmapped registrations: " + report.unmappedRegistrations());
        assertTrue(report.unmappedArguments().isEmpty(), () -> "Unmapped arguments: " + report.unmappedArguments());
    }
}
