package httpapi

import "agent-boilerplate/apps/auth/internal/domain/identity"

type LoginRequest struct {
	Body struct {
		PresetID  string             `json:"preset_id,omitempty" doc:"Demo preset account ID (e.g. tenant-a-admin)"`
		Email     string             `json:"email,omitempty" doc:"Pre-created demo account email"`
		Password  string             `json:"password,omitempty" doc:"Demo account password"`
		Sub       string             `json:"sub,omitempty" doc:"Optional subject identifier when not using preset_id"`
		TenantID  identity.TenantID  `json:"tenant_id,omitempty" enum:"tenant-a,tenant-b" doc:"Tenant ID"`
		Role      identity.Role      `json:"role,omitempty" enum:"admin,staff,viewer" doc:"RBAC role"`
		ActorType identity.ActorType `json:"actor_type,omitempty" enum:"human,agent" doc:"Actor type (defaults to human)"`
	}
}

type LoginResponse struct {
	Body struct {
		Token     string          `json:"token"`
		Claims    identity.Claims `json:"claims"`
		ExpiresIn int             `json:"expires_in"`
	}
}

type PresetsResponse struct {
	Body struct {
		Presets []identity.DemoPreset `json:"presets"`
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
		Claims identity.Claims `json:"claims"`
	}
}

type VerifyResponse struct {
	Body struct {
		Valid  bool            `json:"valid"`
		Claims identity.Claims `json:"claims"`
	}
}

type HealthResponse struct {
	Body struct {
		Status string `json:"status"`
	}
}
