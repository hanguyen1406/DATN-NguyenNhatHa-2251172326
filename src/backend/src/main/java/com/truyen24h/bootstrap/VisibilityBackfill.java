package com.truyen24h.bootstrap;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Profile("docker")
@Component
@RequiredArgsConstructor
public class VisibilityBackfill implements ApplicationRunner {

    private final JdbcTemplate jdbcTemplate;

    @Override
    public void run(ApplicationArguments args) {
        jdbcTemplate.update("UPDATE mangas SET visibility = 'PUBLISHED' " +
                "WHERE visibility IS NULL OR btrim(visibility) = ''");
    }
}
