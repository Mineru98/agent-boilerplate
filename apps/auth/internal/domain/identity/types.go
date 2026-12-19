package identity

import (
	"errors"
	"fmt"
)

type TenantID string

const (
	TenantA TenantID = "tenant-a"
	TenantB TenantID = "tenant-b"
)

type Role string

const (
	RoleAdmin  Role = "admin"
	RoleStaff  Role = "staff"
	RoleViewer Role = "viewer"
)

type ActorType string

const (
	ActorHuman ActorType = "human"
	ActorAgent ActorType = "agent"
)

var (
	ErrInvalidToken  = errors.New("invalid or expired token")
	ErrUnknownPreset = errors.New("unknown preset account")
)

type Claims struct {
	Sub       string    `json:"sub"`
	TenantID  TenantID  `json:"tenant_id"`
	Role      Role      `json:"role"`
	ActorType ActorType `json:"actor_type"`
	Exp       int64     `json:"exp"`
	Iat       int64     `json:"iat,omitempty"`
}

type DemoPreset struct {
	ID          string    `json:"id"`
	Label       string    `json:"label"`
	Company     string    `json:"company"`
	Name        string    `json:"name"`
	Title       string    `json:"title"`
	Email       string    `json:"email"`
	Password    string    `json:"-"`
	Sub         string    `json:"sub"`
	TenantID    TenantID  `json:"tenant_id"`
	Role        Role      `json:"role"`
	ActorType   ActorType `json:"actor_type"`
	Description string    `json:"description"`
}

func ValidateTenant(t TenantID) error {
	switch t {
	case TenantA, TenantB:
		return nil
	default:
		return fmt.Errorf("unsupported tenant_id: %q", t)
	}
}

func ValidateRole(r Role) error {
	switch r {
	case RoleAdmin, RoleStaff, RoleViewer:
		return nil
	default:
		return fmt.Errorf("unsupported role: %q", r)
	}
}

func ValidateActorType(a ActorType) error {
	switch a {
	case ActorHuman, ActorAgent:
		return nil
	default:
		return fmt.Errorf("unsupported actor_type: %q", a)
	}
}
