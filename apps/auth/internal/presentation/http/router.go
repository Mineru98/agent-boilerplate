package httpapi

import (
	"context"
	"net/http"

	authapp "agent-boilerplate/apps/auth/internal/application/auth"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humagin"
	"github.com/gin-gonic/gin"
)

func NewRouter(service *authapp.Service) *gin.Engine {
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
		res.Body.Presets = service.ListPresets()
		return res, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "auth-login",
		Method:      http.MethodPost,
		Path:        "/auth/login",
		Summary:     "Issue short-lived JWT for demo preset or explicit tenant/role",
		Tags:        []string{"Auth"},
	}, func(_ context.Context, input *LoginRequest) (*LoginResponse, error) {
		result, err := service.Login(authapp.LoginCommand{
			PresetID:  input.Body.PresetID,
			Email:     input.Body.Email,
			Password:  input.Body.Password,
			Sub:       input.Body.Sub,
			TenantID:  input.Body.TenantID,
			Role:      input.Body.Role,
			ActorType: input.Body.ActorType,
		})
		if err != nil {
			return nil, huma.Error400BadRequest(err.Error())
		}

		res := &LoginResponse{}
		res.Body.Token = result.Token
		res.Body.Claims = result.Claims
		res.Body.ExpiresIn = result.ExpiresIn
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
		claims, err := service.Verify(rawToken)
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
		claims, err := service.Verify(rawToken)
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
