package domain

// User is an account holder. Money is stored as integer pence (never floats).
//
// PasswordHash/PasswordSalt are persisted by the store but are credentials and
// must NEVER be serialized to an API response — the HTTP layer projects users
// through a public view (see httpapi.viewUser) that omits them.
type User struct {
	ID          string   `json:"id"`
	Email       string   `json:"email"`
	DisplayName string   `json:"displayName"`
	AvatarURL   string   `json:"avatarUrl,omitempty"`
	Roles       []string `json:"roles"`
	WalletPence int      `json:"walletPence"`
	CreatedAt   string   `json:"createdAt"`

	// Credentials (optional, additive). hex(sha256(salt + password)) + per-user
	// hex salt from crypto/rand. Populated by AuthService; never sent to clients.
	PasswordHash string `json:"passwordHash,omitempty"`
	PasswordSalt string `json:"passwordSalt,omitempty"`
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
