package dev.iainkirkham.mental_planner_backend;

import dev.iainkirkham.mental_planner_backend.config.TestcontainersConfiguration;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.TypeExcludeFilter;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.core.type.classreading.MetadataReader;
import org.springframework.core.type.classreading.MetadataReaderFactory;

/**
 * The real backend on a throwaway database, for the frontend's signed-in end-to-end tests.
 * Started by {@code gradlew bootTestRun}; the database container is removed when it stops.
 *
 * <p>Everything except the database is the production configuration, including Clerk JWT validation.
 */
public class SignedInE2eBackend {

    public static void main(String[] args) {
        SpringApplication application =
                new SpringApplication(AdhdFocusCompanionApplication.class, TestcontainersConfiguration.class);
        application.addInitializers(context -> context.getBeanFactory()
                .registerSingleton("testConfigurationExcludeFilter", new TestConfigurationExcludeFilter()));
        application.run(args);
    }

    /**
     * Outside a test run, component scanning would pick up every {@code @TestConfiguration} on the
     * test classpath, including the one that makes every request the same fake user.
     */
    private static class TestConfigurationExcludeFilter extends TypeExcludeFilter {
        @Override
        public boolean match(MetadataReader reader, MetadataReaderFactory factory) {
            return reader.getAnnotationMetadata().hasAnnotation(TestConfiguration.class.getName());
        }
    }
}
