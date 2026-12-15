package com.trainingapp.training.client;

import com.trainingapp.training.dto.SessionCompletedEvent;
import com.trainingapp.training.dto.SessionUncompletedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.util.retry.Retry;
import java.time.Duration;

/**
 * Client for sending fire-and-forget notifications to the analytics service.
 */
@Component
public class AnalyticsNotificationClient {

    private static final Logger log = LoggerFactory.getLogger(AnalyticsNotificationClient.class);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(5);

    private final WebClient webClient;
    private final String analyticsServiceUrl;

    public AnalyticsNotificationClient(WebClient.Builder webClientBuilder, 
                                       @Value("${app.analytics.url}") String analyticsServiceUrl) {
        this.webClient = webClientBuilder.build();
        this.analyticsServiceUrl = analyticsServiceUrl;
    }

    private Retry retrySpec() {
        return Retry.backoff(3, Duration.ofSeconds(1))
                .filter(err -> !(err instanceof WebClientResponseException ex && ex.getStatusCode().is4xxClientError()));
    }

    /**
     * Sends the completed session payload to the analytics service.
     * Errors are caught and logged to prevent the training service from failing if analytics is down.
     *
     * @param event The session completed event payload
     */
    public void notifySessionCompleted(SessionCompletedEvent event) {
        String url = analyticsServiceUrl + "/internal/events/session-completed";
        
        webClient.post()
            .uri(url)
            .bodyValue(event)
            .retrieve()
            .toBodilessEntity()
            .timeout(REQUEST_TIMEOUT)
            .retryWhen(retrySpec())
            .doOnSuccess(res -> log.info("Successfully notified analytics service for session: {}", event.sessionId()))
            .doOnError(e -> log.error("Failed to notify analytics service for session: {}. Error: {}", event.sessionId(), e.getMessage()))
            .subscribe(); // Fire and forget
    }

    /**
     * Sends the uncompleted session payload to the analytics service.
     * Errors are caught and logged.
     *
     * @param event The session uncompleted event payload
     */
    public void notifySessionUncompleted(SessionUncompletedEvent event) {
        String url = analyticsServiceUrl + "/internal/events/session-uncompleted";
        
        webClient.post()
            .uri(url)
            .bodyValue(event)
            .retrieve()
            .toBodilessEntity()
            .timeout(REQUEST_TIMEOUT)
            .retryWhen(retrySpec())
            .doOnSuccess(res -> log.info("Successfully notified analytics service for uncompleted session: {}", event.sessionId()))
            .doOnError(e -> log.error("Failed to notify analytics service for uncompleted session: {}. Error: {}", event.sessionId(), e.getMessage()))
            .subscribe(); // Fire and forget
    }

    public void notifySessionUncompletedSync(SessionUncompletedEvent event) {
        String url = analyticsServiceUrl + "/internal/events/session-uncompleted";
        webClient.post()
            .uri(url)
            .bodyValue(event)
            .retrieve()
            .toBodilessEntity()
            .timeout(REQUEST_TIMEOUT)
            .retryWhen(retrySpec())
            .block();
    }

    public void notifySessionCompletedSync(SessionCompletedEvent event) {
        String url = analyticsServiceUrl + "/internal/events/session-completed";
        webClient.post()
            .uri(url)
            .bodyValue(event)
            .retrieve()
            .toBodilessEntity()
            .timeout(REQUEST_TIMEOUT)
            .retryWhen(retrySpec())
            .block();
    }
}
