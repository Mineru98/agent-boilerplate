package main

import (
	"bufio"
	"log"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	authapp "agent-boilerplate/apps/auth/internal/application/auth"
	"agent-boilerplate/apps/auth/internal/infrastructure/persistence"
	"agent-boilerplate/apps/auth/internal/infrastructure/token"
	httpapi "agent-boilerplate/apps/auth/internal/presentation/http"

	"github.com/gin-gonic/gin"
)

func main() {
	loadDotEnv(filepath.Join("..", "..", ".env"))
	loadDotEnv(".env")

	if os.Getenv("GIN_MODE") == "" {
		gin.SetMode(gin.ReleaseMode)
	}

	port := envOr("AUTH_PORT", "8080")
	secret := envOr("JWT_SECRET", "dev-only-local-jwt-secret-change-in-production-32bytes")
	ttlSeconds := envIntOr("JWT_TTL_SECONDS", 900)

	presets := persistence.NewInMemoryPresetRepository()
	tokens := token.NewJwtTokenService(secret, time.Duration(ttlSeconds)*time.Second)
	authService := authapp.NewService(presets, tokens)
	router := httpapi.NewRouter(authService)

	addr := ":" + port
	log.Printf("[auth] listening on http://localhost%s (OpenAPI: /openapi.json, Docs: /docs)", addr)
	if err := router.Run(addr); err != nil {
		log.Fatalf("[auth] server error: %v", err)
	}
}

func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, val, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		key = strings.TrimSpace(key)
		val = strings.TrimSpace(val)
		val = strings.Trim(val, `"'`)
		if key == "" {
			continue
		}
		if _, exists := os.LookupEnv(key); !exists {
			_ = os.Setenv(key, val)
		}
	}
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func envIntOr(key string, fallback int) int {
	v := os.Getenv(key)
	if v == "" {
		return fallback
	}
	n, err := strconv.Atoi(v)
	if err != nil || n <= 0 {
		return fallback
	}
	return n
}
