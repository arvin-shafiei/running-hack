package domain

// User is an account holder. Money is stored as integer pence (never floats).
type User struct {
	ID          string   `json:"id"`
	Email       string   `json:"email"`
	DisplayName string   `json:"displayName"`
	AvatarURL   string   `json:"avatarUrl,omitempty"`
	Roles       []string `json:"roles"`
	WalletPence int      `json:"walletPence"`
	CreatedAt   string   `json:"createdAt"`
}

// HasRole reports whether the user holds the given global role.
func (u *User) HasRole(role string) bool {
	for _, r := range u.Roles {
		if r == role {
			return true
		}
	}
	return false
}

// IsAdmin reports whether the user holds the global admin role.
func (u *User) IsAdmin() bool { return u.HasRole(GlobalRoleAdmin) }
