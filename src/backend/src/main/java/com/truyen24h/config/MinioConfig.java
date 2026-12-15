package com.truyen24h.config;

import io.minio.MinioClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

@Configuration
public class MinioConfig {

    @Value("${minio.endpoint:http://localhost:9000}")
    private String endpoint;

    @Value("${app.storage.public-minio-url:}")
    private String publicMinioUrl;

    @Value("${minio.accessKey:minioadmin}")
    private String accessKey;

    @Value("${minio.secretKey:minioadmin}")
    private String secretKey;

    @Value("${minio.region:us-east-1}")
    private String region;

    @Bean
    @Primary
    public MinioClient minioClient() {
        try {
            return MinioClient.builder()
                    .endpoint(endpoint)
                    .credentials(accessKey, secretKey)
                    .region(region)
                    .build();
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Dedicated offline-signing client bound to the public MinIO URL (e.g. http://localhost:9000)
     * with a static region so AWS SigV4 Host signatures match browser requests directly.
     */
    @Bean("presignMinioClient")
    public MinioClient presignMinioClient() {
        String signEndpoint = (publicMinioUrl != null && !publicMinioUrl.isBlank())
                ? publicMinioUrl
                : endpoint;
        try {
            return MinioClient.builder()
                    .endpoint(signEndpoint)
                    .credentials(accessKey, secretKey)
                    .region(region)
                    .build();
        } catch (Exception e) {
            return null;
        }
    }
}
