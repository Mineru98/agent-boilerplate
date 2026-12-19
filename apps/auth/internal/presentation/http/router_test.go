package httpapi_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	authapp "agent-boilerplate/apps/auth/internal/application/auth"
	"agent-boilerplate/apps/auth/internal/domain/identity"
	"agent-boilerplate/apps/auth/internal/infrastructure/persistence"
	"agent-boilerplate/apps/auth/internal/infrastructure/token"
	httpapi "agent-boilerplate/apps/auth/internal/presentation/http"

	"github.com/gin-gonic/gin"
)

func setupTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	presets := persistence.NewInMemoryPresetRepository()
	tokens := token.NewJwtTokenService("test-secret-key-for-unit-tests-only", 5*time.Minute)
	service := authapp.NewService(presets, tokens)
	return httpapi.NewRouter(service)
}

func TestLoginMeVerifyAndOpenAPI(t *testing.T) {
	router := setupTestRouter()

	loginBody := bytes.NewBufferString(`{"preset_id":"tenant-a-viewer"}`)
	loginReq := httptest.NewRequest(http.MethodPost, "/auth/login", loginBody)
	loginReq.Header.Set("Content-Type", "application/json")
	loginRec := httptest.NewRecorder()
	router.ServeHTTP(loginRec, loginReq)

	if loginRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on login, got %d: %s", loginRec.Code, loginRec.Body.String())
	}

	var loginResp struct {
		Token  string          `json:"token"`
		Claims identity.Claims `json:"claims"`
	}
	if err := json.Unmarshal(loginRec.Body.Bytes(), &loginResp); err != nil {
		t.Fatalf("decode login response: %v", err)
	}
	if loginResp.Token == "" || loginResp.Claims.TenantID != identity.TenantA || loginResp.Claims.Role != identity.RoleViewer {
		t.Fatalf("unexpected login response: %+v", loginResp)
	}

	meReq := httptest.NewRequest(http.MethodGet, "/auth/me", nil)
	meReq.Header.Set("Authorization", "Bearer "+loginResp.Token)
	meRec := httptest.NewRecorder()
	router.ServeHTTP(meRec, meReq)
	if meRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /auth/me, got %d: %s", meRec.Code, meRec.Body.String())
	}

	verifyReq := httptest.NewRequest(http.MethodGet, "/auth/verify", nil)
	verifyReq.Header.Set("Authorization", "Bearer "+loginResp.Token)
	verifyRec := httptest.NewRecorder()
	router.ServeHTTP(verifyRec, verifyReq)
	if verifyRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /auth/verify, got %d: %s", verifyRec.Code, verifyRec.Body.String())
	}

	badVerifyReq := httptest.NewRequest(http.MethodGet, "/auth/verify", nil)
	badVerifyReq.Header.Set("Authorization", "Bearer invalid.token.value")
	badVerifyRec := httptest.NewRecorder()
	router.ServeHTTP(badVerifyRec, badVerifyReq)
	if badVerifyRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on invalid token, got %d", badVerifyRec.Code)
	}

	specReq := httptest.NewRequest(http.MethodGet, "/openapi.json", nil)
	specRec := httptest.NewRecorder()
	router.ServeHTTP(specRec, specReq)
	if specRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /openapi.json, got %d", specRec.Code)
	}
	var spec map[string]any
	if err := json.Unmarshal(specRec.Body.Bytes(), &spec); err != nil {
		t.Fatalf("decode openapi spec: %v", err)
	}
	if spec["openapi"] != "3.1.0" {
		t.Fatalf("expected OpenAPI 3.1.0, got %v", spec["openapi"])
	}

	emailLoginBody := bytes.NewBufferString(`{"email":"admin@toss-store.kr","password":"demo1234"}`)
	emailReq := httptest.NewRequest(http.MethodPost, "/auth/login", emailLoginBody)
	emailReq.Header.Set("Content-Type", "application/json")
	emailRec := httptest.NewRecorder()
	router.ServeHTTP(emailRec, emailReq)
	if emailRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on email login, got %d: %s", emailRec.Code, emailRec.Body.String())
	}

	badPwBody := bytes.NewBufferString(`{"email":"admin@toss-store.kr","password":"wrong"}`)
	badPwReq := httptest.NewRequest(http.MethodPost, "/auth/login", badPwBody)
	badPwReq.Header.Set("Content-Type", "application/json")
	badPwRec := httptest.NewRecorder()
	router.ServeHTTP(badPwRec, badPwReq)
	if badPwRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on wrong password, got %d", badPwRec.Code)
	}
}
