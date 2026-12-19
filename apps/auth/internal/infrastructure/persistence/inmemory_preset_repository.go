package persistence

import (
	"strings"

	"agent-boilerplate/apps/auth/internal/domain/identity"
)

type InMemoryPresetRepository struct {
	presets []identity.DemoPreset
	byID    map[string]identity.DemoPreset
	byEmail map[string]identity.DemoPreset
}

func NewInMemoryPresetRepository() *InMemoryPresetRepository {
	presets := []identity.DemoPreset{
		{
			ID:          "tenant-a-admin",
			Label:       "토스페이먼츠 스토어 · 관리자",
			Company:     "토스페이먼츠 스토어",
			Name:        "김서연",
			Title:       "운영 총괄",
			Email:       "admin@toss-store.kr",
			Password:    "demo1234",
			Sub:         "admin-a",
			TenantID:    identity.TenantA,
			Role:        identity.RoleAdmin,
			ActorType:   identity.ActorHuman,
			Description: "품목·재고·주문 전체 관리 및 AI 전체 명령",
		},
		{
			ID:          "tenant-a-staff",
			Label:       "토스페이먼츠 스토어 · 담당자",
			Company:     "토스페이먼츠 스토어",
			Name:        "박민준",
			Title:       "영업 담당",
			Email:       "staff@toss-store.kr",
			Password:    "demo1234",
			Sub:         "staff-a",
			TenantID:    identity.TenantA,
			Role:        identity.RoleStaff,
			ActorType:   identity.ActorHuman,
			Description: "품목 조회 및 주문 생성",
		},
		{
			ID:          "tenant-a-viewer",
			Label:       "토스페이먼츠 스토어 · 열람자",
			Company:     "토스페이먼츠 스토어",
			Name:        "이지은",
			Title:       "정산 감사",
			Email:       "viewer@toss-store.kr",
			Password:    "demo1234",
			Sub:         "viewer-a",
			TenantID:    identity.TenantA,
			Role:        identity.RoleViewer,
			ActorType:   identity.ActorHuman,
			Description: "품목·주문 읽기 전용 조회",
		},
		{
			ID:          "tenant-b-admin",
			Label:       "한빛 스마트 물류 · 관리자",
			Company:     "한빛 스마트 물류",
			Name:        "최도윤",
			Title:       "물류 센터장",
			Email:       "admin@hanbit-logis.kr",
			Password:    "demo1234",
			Sub:         "admin-b",
			TenantID:    identity.TenantB,
			Role:        identity.RoleAdmin,
			ActorType:   identity.ActorHuman,
			Description: "한빛 물류 격리 데이터 전체 관리",
		},
		{
			ID:          "tenant-b-staff",
			Label:       "한빛 스마트 물류 · 담당자",
			Company:     "한빛 스마트 물류",
			Name:        "정하윤",
			Title:       "출고 매니저",
			Email:       "staff@hanbit-logis.kr",
			Password:    "demo1234",
			Sub:         "staff-b",
			TenantID:    identity.TenantB,
			Role:        identity.RoleStaff,
			ActorType:   identity.ActorHuman,
			Description: "한빛 물류 품목 조회 및 주문 생성",
		},
		{
			ID:          "tenant-b-viewer",
			Label:       "한빛 스마트 물류 · 열람자",
			Company:     "한빛 스마트 물류",
			Name:        "강태우",
			Title:       "재고 감사",
			Email:       "viewer@hanbit-logis.kr",
			Password:    "demo1234",
			Sub:         "viewer-b",
			TenantID:    identity.TenantB,
			Role:        identity.RoleViewer,
			ActorType:   identity.ActorHuman,
			Description: "한빛 물류 읽기 전용 조회",
		},
	}

	byID := make(map[string]identity.DemoPreset, len(presets))
	byEmail := make(map[string]identity.DemoPreset, len(presets))
	for _, p := range presets {
		byID[p.ID] = p
		byEmail[strings.ToLower(p.Email)] = p
	}
	return &InMemoryPresetRepository{presets: presets, byID: byID, byEmail: byEmail}
}

func (r *InMemoryPresetRepository) List() []identity.DemoPreset {
	out := make([]identity.DemoPreset, len(r.presets))
	copy(out, r.presets)
	return out
}

func (r *InMemoryPresetRepository) FindByID(id string) (identity.DemoPreset, bool) {
	p, ok := r.byID[id]
	return p, ok
}

func (r *InMemoryPresetRepository) FindByEmail(email string) (identity.DemoPreset, bool) {
	p, ok := r.byEmail[strings.ToLower(strings.TrimSpace(email))]
	return p, ok
}
