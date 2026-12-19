package authapp

import (
	"fmt"
	"strings"

	"agent-boilerplate/apps/auth/internal/domain/identity"
)

type LoginCommand struct {
	PresetID  string
	Email     string
	Password  string
	Sub       string
	TenantID  identity.TenantID
	Role      identity.Role
	ActorType identity.ActorType
}

type LoginResult struct {
	Token     string
	Claims    identity.Claims
	ExpiresIn int
}

type Service struct {
	presets identity.PresetRepository
	tokens  identity.TokenService
}

func NewService(presets identity.PresetRepository, tokens identity.TokenService) *Service {
	return &Service{presets: presets, tokens: tokens}
}

func (s *Service) ListPresets() []identity.DemoPreset {
	return s.presets.List()
}

func (s *Service) Login(cmd LoginCommand) (LoginResult, error) {
	issueInput, err := s.resolveIssueInput(cmd)
	if err != nil {
		return LoginResult{}, err
	}

	token, claims, err := s.tokens.Issue(issueInput)
	if err != nil {
		return LoginResult{}, err
	}

	return LoginResult{
		Token:     token,
		Claims:    claims,
		ExpiresIn: s.tokens.TTLSeconds(),
	}, nil
}

func (s *Service) Verify(rawToken string) (identity.Claims, error) {
	return s.tokens.Verify(rawToken)
}

func (s *Service) resolveIssueInput(cmd LoginCommand) (identity.IssueInput, error) {
	if cmd.Email != "" {
		preset, ok := s.presets.FindByEmail(cmd.Email)
		if !ok || (cmd.Password != "" && cmd.Password != preset.Password) {
			return identity.IssueInput{}, fmt.Errorf("invalid email or password")
		}
		actorType := preset.ActorType
		if cmd.ActorType != "" {
			actorType = cmd.ActorType
		}
		return identity.IssueInput{
			Sub:       preset.Sub,
			TenantID:  preset.TenantID,
			Role:      preset.Role,
			ActorType: actorType,
		}, nil
	}

	if cmd.PresetID != "" {
		preset, ok := s.presets.FindByID(cmd.PresetID)
		if !ok {
			return identity.IssueInput{}, fmt.Errorf("%w: %s", identity.ErrUnknownPreset, cmd.PresetID)
		}
		actorType := preset.ActorType
		if cmd.ActorType != "" {
			actorType = cmd.ActorType
		}
		return identity.IssueInput{
			Sub:       preset.Sub,
			TenantID:  preset.TenantID,
			Role:      preset.Role,
			ActorType: actorType,
		}, nil
	}

	if cmd.TenantID == "" || cmd.Role == "" {
		return identity.IssueInput{}, fmt.Errorf("provide either preset_id or both tenant_id and role")
	}

	actorType := cmd.ActorType
	if actorType == "" {
		actorType = identity.ActorHuman
	}
	sub := cmd.Sub
	if sub == "" {
		sub = fmt.Sprintf("%s-%s", cmd.Role, strings.TrimPrefix(string(cmd.TenantID), "tenant-"))
	}

	return identity.IssueInput{
		Sub:       sub,
		TenantID:  cmd.TenantID,
		Role:      cmd.Role,
		ActorType: actorType,
	}, nil
}
