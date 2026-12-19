package handler

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"agent-boilerplate/apps/auth/internal/auth"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humagin"
	"github.com/gin-gonic/gin"
)

type LoginRequest struct {
	Body struct {
		PresetID  string         `json:"preset_id,omitempty" doc:"Demo preset account ID (e.g. tenant-a-admin)"`
		Email     string         `json:"email,omitempty" doc:"Pre-created demo account email"`
		Password  string         `json:"password,omitempty" doc:"Demo account password"`
		Sub       string         `json:"sub,omitempty" doc:"Optional subject identifier when not using preset_id"`
		TenantID  auth.TenantID  `json:"tenant_id,omitempty" enum:"tenant-a,tenant-b" doc:"Tenant ID"`
		Role      auth.Role      `json:"role,omitempty" enum:"admin,staff,viewer" doc:"RBAC role"`
		ActorType auth.ActorType `json:"actor_type,omitempty" enum:"human,agent" doc:"Actor type (defaults to human)"`
	}
}

type LoginResponse struct {
	Body struct {
		Token     string      `json:"token"`
		Claims    auth.Claims `json:"claims"`
		ExpiresIn int         `json:"expires_in"`
	}
}

type PresetsResponse struct {
	Body struct {
		Presets []auth.DemoPreset `json:"presets"`
	}
}

type BearerInput struct {
	Authorization string `header:"Authorization" doc:"Bearer <jwt>"`
}

type VerifyInput struct {
	Authorization string `header:"Authorization" doc:"Bearer <jwt>"`
	Token         string `query:"token" doc:"Optional token query parameter"`
}

type MeResponse struct {
	Body struct {
		Claims auth.Claims `json:"claims"`
	}
}

type VerifyResponse struct {
	Body struct {
		Valid  bool        `json:"valid"`
		Claims auth.Claims `json:"claims"`
	}
}

type HealthResponse struct {
	Body struct {
		Status string `json:"status"`
	}
}

func NewRouter(presets auth.PresetRepository, tokens auth.TokenService) *gin.Engine {
	router := gin.New()
	router.Use(gin.Recovery(), corsMiddleware())

	cfg := huma.DefaultConfig("Mini ERP Demo Auth API", "0.1.0")
	cfg.Info.Description = "Demo multi-tenant JWT issuer and verifier with OpenAPI 3.1."
	api := humagin.New(router, cfg)

	huma.Register(api, huma.Operation{
		OperationID: "health",
		Method:      http.MethodGet,
		Path:        "/health",
		Summary:     "Service health check",
	}, func(_ context.Context, _ *struct{}) (*HealthResponse, error) {
		res := &HealthResponse{}
		res.Body.Status = "ok"
		return res, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "list-presets",
		Method:      http.MethodGet,
		Path:        "/auth/presets",
		Summary:     "List demo login presets",
		Tags:        []string{"Auth"},
	}, func(_ context.Context, _ *struct{}) (*PresetsResponse, error) {
		res := &PresetsResponse{}
		res.Body.Presets = presets.List()
		return res, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "auth-login",
		Method:      http.MethodPost,
		Path:        "/auth/login",
		Summary:     "Issue short-lived JWT for demo preset or explicit tenant/role",
		Tags:        []string{"Auth"},
	}, func(_ context.Context, input *LoginRequest) (*LoginResponse, error) {
		issueInput, err := resolveLoginInput(presets, input)
		if err != nil {
			return nil, huma.Error400BadRequest(err.Error())
		}

		token, claims, err := tokens.Issue(issueInput)
		if err != nil {
			return nil, huma.Error400BadRequest(err.Error())
		}

		res := &LoginResponse{}
		res.Body.Token = token
		res.Body.Claims = claims
		res.Body.ExpiresIn = tokens.TTLSeconds()
		return res, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "auth-me",
		Method:      http.MethodGet,
		Path:        "/auth/me",
		Summary:     "Return current JWT claims",
		Tags:        []string{"Auth"},
	}, func(_ context.Context, input *BearerInput) (*MeResponse, error) {
		rawToken, ok := extractBearer(input.Authorization)
		if !ok {
			return nil, huma.Error401Unauthorized("missing Bearer token")
		}
		claims, err := tokens.Verify(rawToken)
		if err != nil {
			return nil, huma.Error401Unauthorized("invalid or expired token")
		}
		res := &MeResponse{}
		res.Body.Claims = claims
		return res, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "auth-verify",
		Method:      http.MethodGet,
		Path:        "/auth/verify",
		Summary:     "Verify JWT token validity",
		Tags:        []string{"Auth"},
	}, func(_ context.Context, input *VerifyInput) (*VerifyResponse, error) {
		rawToken, ok := extractBearer(input.Authorization)
		if !ok && input.Token != "" {
			rawToken = input.Token
			ok = true
		}
		if !ok {
			return nil, huma.Error401Unauthorized("missing Bearer token")
		}
		claims, err := tokens.Verify(rawToken)
		if err != nil {
			return nil, huma.Error401Unauthorized("invalid or expired token")
		}
		res := &VerifyResponse{}
		res.Body.Valid = true
		res.Body.Claims = claims
		return res, nil
	})

	return router
}

func resolveLoginInput(presets auth.PresetRepository, req *LoginRequest) (auth.IssueInput, error) {
	if req.Body.Email != "" {
		preset, ok := presets.FindByEmail(req.Body.Email)
		if !ok || (req.Body.Password != "" && req.Body.Password != preset.Password) {
			return auth.IssueInput{}, fmt.Errorf("invalid email or password")
		}
		actorType := preset.ActorType
		if req.Body.ActorType != "" {
			actorType = req.Body.ActorType
		}
		return auth.IssueInput{
			Sub:       preset.Sub,
			TenantID:  preset.TenantID,
			Role:      preset.Role,
			ActorType: actorType,
		}, nil
	}

	if req.Body.PresetID != "" {
		preset, ok := presets.FindByID(req.Body.PresetID)
		if !ok {
			return auth.IssueInput{}, fmt.Errorf("%w: %s", auth.ErrUnknownPreset, req.Body.PresetID)
		}
		actorType := preset.ActorType
		if req.Body.ActorType != "" {
			actorType = req.Body.ActorType
		}
		return auth.IssueInput{
			Sub:       preset.Sub,
			TenantID:  preset.TenantID,
			Role:      preset.Role,
			ActorType: actorType,
		}, nil
	}

	if req.Body.TenantID == "" || req.Body.Role == "" {
		return auth.IssueInput{}, fmt.Errorf("provide either preset_id or both tenant_id and role")
	}

	actorType := req.Body.ActorType
	if actorType == "" {
		actorType = auth.ActorHuman
	}
	sub := req.Body.Sub
	if sub == "" {
		sub = fmt.Sprintf("%s-%s", req.Body.Role, strings.TrimPrefix(string(req.Body.TenantID), "tenant-"))
	}

	return auth.IssueInput{
		Sub:       sub,
		TenantID:  req.Body.TenantID,
		Role:      req.Body.Role,
		ActorType: actorType,
	}, nil
}

func extractBearer(header string) (string, bool) {
	if header == "" {
		return "", false
	}
	parts := strings.SplitN(strings.TrimSpace(header), " ", 2)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || strings.TrimSpace(parts[1]) == "" {
		return "", false
	}
	return strings.TrimSpace(parts[1]), true
}

func corsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Actor-Type")
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}
