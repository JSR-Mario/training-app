package com.trainingapp.training.service;

import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

/**
 * Evicts a single user's dashboard summary cache entries across all possible
 * local calendar dates (UTC-1, UTC, UTC+1) in O(1) without clearing other users' caches.
 */
@Component
public class DashboardCacheEvictor {

    private static final String CACHE_NAME = "dashboardSummary:v1";

    private final CacheManager cacheManager;

    public DashboardCacheEvictor(CacheManager cacheManager) {
        this.cacheManager = cacheManager;
    }

    public void evictForUser(UUID userId) {
        if (userId == null) {
            return;
        }
        Cache cache = cacheManager.getCache(CACHE_NAME);
        if (cache == null) {
            return;
        }
        LocalDate utcToday = LocalDate.now(ZoneOffset.UTC);
        String prefix = userId + ":";
        cache.evict(prefix + utcToday.minusDays(1));
        cache.evict(prefix + utcToday);
        cache.evict(prefix + utcToday.plusDays(1));
    }
}
