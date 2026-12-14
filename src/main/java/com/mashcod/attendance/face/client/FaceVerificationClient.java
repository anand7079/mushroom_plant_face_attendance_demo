package com.mashcod.attendance.face.client;

import com.mashcod.attendance.face.client.dto.EmbeddingResponse;
import com.mashcod.attendance.face.client.dto.LivenessCheckResponse;
import com.mashcod.attendance.face.client.dto.VerifyRequest;
import com.mashcod.attendance.face.client.dto.VerifyResponse;
import com.mashcod.attendance.face.config.FaceServiceProperties;
import com.mashcod.attendance.face.exception.FaceServiceException;
import com.mashcod.attendance.face.exception.FaceServiceUnavailableException;
import org.springframework.beans.factory.annotation.Value;
import io.netty.channel.ChannelOption;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.netty.http.client.HttpClient;
import reactor.core.publisher.Mono;

import java.time.Duration;

@Component
public class FaceVerificationClient {

    private static final Logger log = LoggerFactory.getLogger(FaceVerificationClient.class);

    private final WebClient webClient;
    private final long startupWaitMs;

    public FaceVerificationClient(FaceServiceProperties properties,
                                  @Value("${face.service.startup-wait-ms:120000}") long startupWaitMs) {
        this.startupWaitMs = Math.max(0, startupWaitMs);
        HttpClient httpClient = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, properties.getConnectTimeoutMs())
                .responseTimeout(Duration.ofMillis(properties.getReadTimeoutMs()));
        this.webClient = WebClient.builder()
                .baseUrl(properties.getBaseUrl())
                .defaultHeader("X-API-Key", properties.getApiKey())
                .clientConnector(new ReactorClientHttpConnector(httpClient))
                .build();
    }

    public EmbeddingResponse generateEmbedding(byte[] imageBytes, String filename, String contentType) {
        try {
            waitUntilReady();
            MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
            org.springframework.core.io.ByteArrayResource resource = new org.springframework.core.io.ByteArrayResource(imageBytes) {
                @Override
                public String getFilename() {
                    return filename;
                }
            };
            parts.add("file", resource);

            return webClient.post()
                    .uri("/api/v1/face-service/embeddings")
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .bodyValue(parts)
                    .retrieve()
                    .onStatus(HttpStatusCode::isError, this::handleError)
                    .bodyToMono(EmbeddingResponse.class)
                    .block();
        } catch (FaceServiceException ex) {
            throw ex;
        } catch (WebClientResponseException ex) {
            throw handleError(ex);
        } catch (Exception ex) {
            throw new FaceServiceUnavailableException("Face service embedding call failed", ex);
        }
    }

    public VerifyResponse verifyEmbeddings(VerifyRequest request) {
        try {
            waitUntilReady();
            return webClient.post()
                    .uri("/api/v1/face-service/verify")
                    .contentType(MediaType.APPLICATION_JSON)
                    .bodyValue(request)
                    .retrieve()
                    .onStatus(HttpStatusCode::isError, this::handleError)
                    .bodyToMono(VerifyResponse.class)
                    .block();
        } catch (FaceServiceException ex) {
            throw ex;
        } catch (WebClientResponseException ex) {
            throw handleError(ex);
        } catch (Exception ex) {
            throw new FaceServiceUnavailableException("Face service verify call failed", ex);
        }
    }

    public LivenessCheckResponse checkLiveness(byte[] imageBytes, String filename, String contentType) {
        try {
            waitUntilReady();
            MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
            org.springframework.core.io.ByteArrayResource resource = new org.springframework.core.io.ByteArrayResource(imageBytes) {
                @Override
                public String getFilename() {
                    return filename;
                }
            };
            parts.add("file", resource);

            return webClient.post()
                    .uri("/api/v1/face-service/liveness/check")
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .bodyValue(parts)
                    .retrieve()
                    .onStatus(HttpStatusCode::isError, this::handleError)
                    .bodyToMono(LivenessCheckResponse.class)
                    .block();
        } catch (FaceServiceException ex) {
            throw ex;
        } catch (WebClientResponseException ex) {
            throw handleError(ex);
        } catch (Exception ex) {
            throw new FaceServiceUnavailableException("Face service liveness call failed", ex);
        }
    }

    private Mono<? extends Throwable> handleError(ClientResponse response) {
        return response.bodyToMono(String.class).defaultIfEmpty("")
                .map(body -> errorFor(response.statusCode(), body));
    }

    private FaceServiceException errorFor(HttpStatusCode status, String body) {
        String detail = body == null ? "" : body.strip();
        if (detail.length() > 400) detail = detail.substring(0, 400);
        String message = "Face service returned HTTP " + status.value()
                + (detail.isEmpty() ? "" : ": " + detail);
        log.warn("{}", message);
        if (status.is5xxServerError() || status.value() == 429) {
            return new FaceServiceUnavailableException(message);
        }
        return new FaceServiceException(message, "FACE_SERVICE_ERROR_" + status.value());
    }

    private FaceServiceException handleError(WebClientResponseException ex) {
        return errorFor(ex.getStatusCode(), ex.getResponseBodyAsString());
    }

    public boolean isServiceAvailable() {
        try {
            return healthCheck();
        } catch (Exception ex) {
            return false;
        }
    }

    private void waitUntilReady() {
        long deadline = System.nanoTime() + Duration.ofMillis(startupWaitMs).toNanos();
        do {
            try {
                if (healthCheck()) return;
            } catch (Exception ignored) {
                // A cold free instance may fail health probes while it starts; retry below.
            }
            if (System.nanoTime() >= deadline) break;
            try {
                Thread.sleep(3000);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                throw new FaceServiceUnavailableException("Interrupted while waiting for face service", ex);
            }
        } while (System.nanoTime() < deadline);
        throw new FaceServiceUnavailableException("Face service did not become ready before the startup wait expired");
    }

    private boolean healthCheck() {
        Boolean healthy = webClient.get().uri("/health")
                .exchangeToMono(response -> response.releaseBody()
                        .thenReturn(response.statusCode().is2xxSuccessful()))
                .block(Duration.ofSeconds(6));
        return Boolean.TRUE.equals(healthy);
    }
}
