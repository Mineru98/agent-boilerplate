package token

import (
	"fmt"
	"time"

	"agent-boilerplate/apps/auth/internal/domain/identity"

	"github.com/golang-jwt/jwt/v5"
)

type jwtPayload struct {
	TenantID  identity.TenantID  `json:"tenant_id"`
	Role      identity.Role      `json:"role"`
	ActorType identity.ActorType `json:"actor_type"`
	jwt.RegisteredClaims
}

type JwtTokenService struct {
	secret []byte
	ttl    time.Duration
}

func NewJwtTokenService(secret string, ttl time.Duration) *JwtTokenService {
	if ttl <= 0 {
		ttl = 15 * time.Minute
	}
	return &JwtTokenService{
		secret: []byte(secret),
		ttl:    ttl,
	}
}

func (s *JwtTokenService) TTLSeconds() int {
	return int(s.ttl.Seconds())
}

func (s *JwtTokenService) Issue(input identity.IssueInput) (string, identity.Claims, error) {
	if input.Sub == "" {
		return "", identity.Claims{}, fmt.Errorf("sub is required")
	}
	if err := identity.ValidateTenant(input.TenantID); err != nil {
		return "", identity.Claims{}, err
	}
	if err := identity.ValidateRole(input.Role); err != nil {
		return "", identity.Claims{}, err
	}
	if err := identity.ValidateActorType(input.ActorType); err != nil {
		return "", identity.Claims{}, err
	}

	now := time.Now().UTC()
	exp := now.Add(s.ttl)

	payload := jwtPayload{
		TenantID:  input.TenantID,
		Role:      input.Role,
		ActorType: input.ActorType,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   input.Sub,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(exp),
		},
	}

	jwtToken := jwt.NewWithClaims(jwt.SigningMethodHS256, payload)
	signed, err := jwtToken.SignedString(s.secret)
	if err != nil {
		return "", identity.Claims{}, fmt.Errorf("sign jwt: %w", err)
	}

	claims := identity.Claims{
		Sub:       input.Sub,
		TenantID:  input.TenantID,
		Role:      input.Role,
		ActorType: input.ActorType,
		Exp:       exp.Unix(),
		Iat:       now.Unix(),
	}
	return signed, claims, nil
}

func (s *JwtTokenService) Verify(tokenString string) (identity.Claims, error) {
	parsed, err := jwt.ParseWithClaims(
		tokenString,
		&jwtPayload{},
		func(t *jwt.Token) (any, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, identity.ErrInvalidToken
			}
			return s.secret, nil
		},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
	)
	if err != nil || !parsed.Valid {
		return identity.Claims{}, identity.ErrInvalidToken
	}

	payload, ok := parsed.Claims.(*jwtPayload)
	if !ok || payload.Subject == "" || payload.ExpiresAt == nil {
		return identity.Claims{}, identity.ErrInvalidToken
	}
	if err := identity.ValidateTenant(payload.TenantID); err != nil {
		return identity.Claims{}, identity.ErrInvalidToken
	}
	if err := identity.ValidateRole(payload.Role); err != nil {
		return identity.Claims{}, identity.ErrInvalidToken
	}
	if err := identity.ValidateActorType(payload.ActorType); err != nil {
		return identity.Claims{}, identity.ErrInvalidToken
	}

	claims := identity.Claims{
		Sub:       payload.Subject,
		TenantID:  payload.TenantID,
		Role:      payload.Role,
		ActorType: payload.ActorType,
		Exp:       payload.ExpiresAt.Unix(),
	}
	if payload.IssuedAt != nil {
		claims.Iat = payload.IssuedAt.Unix()
	}
	return claims, nil
}
