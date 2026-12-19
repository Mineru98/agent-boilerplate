package identity

type IssueInput struct {
	Sub       string
	TenantID  TenantID
	Role      Role
	ActorType ActorType
}

type PresetRepository interface {
	List() []DemoPreset
	FindByID(id string) (DemoPreset, bool)
	FindByEmail(email string) (DemoPreset, bool)
}

type TokenService interface {
	Issue(input IssueInput) (string, Claims, error)
	Verify(tokenString string) (Claims, error)
	TTLSeconds() int
}
