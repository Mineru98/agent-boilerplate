package auth

import (
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type IssueInput struct {
	Sub       string
	TenantID  TenantID
	Role      Role
	ActorType ActorType
}

type TokenService interface {
	Issue(input IssueInput) (string, Claims, error)
	Verify(tokenString string) (Claims, error)
	TTLSeconds() int
}

type jwtPayload struct {
	TenantID  TenantID  `json:"tenant_id"`
	Role      Role      `json:"role"`
	ActorType ActorType `json:"actor_type"`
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

func (s *JwtTokenService) Issue(input IssueInput) (string, Claims, error) {
	if input.Sub == "" {
		return "", Claims{}, fmt.Errorf("sub is required")
	}
	if err := ValidateTenant(input.TenantID); err != nil {
		return "", Claims{}, err
	}
	if err := ValidateRole(input.Role); err != nil {
		return "", Claims{}, err
	}
	if err := ValidateActorType(input.ActorType); err != nil {
		return "", Claims{}, err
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

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, payload)
	signed, err := token.SignedString(s.secret)
	if err != nil {
		return "", Claims{}, fmt.Errorf("sign jwt: %w", err)
	}

	claims := Claims{
		Sub:       input.Sub,
		TenantID:  input.TenantID,
		Role:      input.Role,
		ActorType: input.ActorType,
		Exp:       exp.Unix(),
		Iat:       now.Unix(),
	}
	return signed, claims, nil
}

func (s *JwtTokenService) Verify(tokenString string) (Claims, error) {
	parsed, err := jwt.ParseWithClaims(
		tokenString,
		&jwtPayload{},
		func(t *jwt.Token) (any, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, ErrInvalidToken
			}
			return s.secret, nil
		},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
	)
	if err != nil || !parsed.Valid {
		return Claims{}, ErrInvalidToken
	}

	payload, ok := parsed.Claims.(*jwtPayload)
	if !ok || payload.Subject == "" || payload.ExpiresAt == nil {
		return Claims{}, ErrInvalidToken
	}
	if err := ValidateTenant(payload.TenantID); err != nil {
		return Claims{}, ErrInvalidToken
	}
	if err := ValidateRole(payload.Role); err != nil {
		return Claims{}, ErrInvalidToken
	}
	if err := ValidateActorType(payload.ActorType); err != nil {
		return Claims{}, ErrInvalidToken
	}

	claims := Claims{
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
