package app

import (
	"context"
	"errors"
	"net/http"
	"time"

	sdk "github.com/L1ndenbaum/stellarmesh-sdk/sdk/go/gateway"
	"github.com/L1ndenbaum/stellarmesh-sdk/sdk/go/gateway/sessionauth"
)

const (
	loginPath           = "/api/v1/auth/login"
	registerPath        = "/api/v1/auth/register"
	logoutPath          = "/api/v1/auth/logout"
	sessionCookie       = "museum_session"
	loginIdentityHeader = "X-Museum-Login-User"
)

type sessionStore interface {
	sessionauth.SessionReader
	Create(context.Context, sessionauth.CreateOptions) (sessionauth.Session, error)
	Revoke(context.Context, string) error
}

var errSessionUnavailable = errors.New("会话服务暂不可用")

func sessionResponseHook(store sessionStore, ttl time.Duration, secure bool) sdk.ResponseHook {
	return func(r *http.Request, status int, headers http.Header) (sdk.HeaderPolicy, error) {
		if r.Method != http.MethodPost || (r.URL.Path != loginPath && r.URL.Path != logoutPath) {
			return sdk.HeaderPolicy{}, nil
		}
		policy := sdk.HeaderPolicy{Set: http.Header{"Cache-Control": {"no-store"}}}
		if status != http.StatusOK {
			return policy, nil
		}
		cookie := &http.Cookie{Name: sessionCookie, Path: "/api/", HttpOnly: true, Secure: secure, SameSite: http.SameSiteLaxMode}
		// Hook 看到的是入站 Cookie 和清理前的受信后端响应头。
		switch r.URL.Path {
		case loginPath:
			userID := headers.Get(loginIdentityHeader)
			if userID == "" {
				return sdk.HeaderPolicy{}, errSessionUnavailable
			}
			session, err := store.Create(r.Context(), sessionauth.CreateOptions{Identity: sdk.Identity{UserID: userID}, TTL: ttl})
			if err != nil {
				return sdk.HeaderPolicy{}, errSessionUnavailable
			}
			cookie.Value, cookie.Expires = session.ID, session.ExpiresAt
		case logoutPath:
			credential, err := r.Cookie(sessionCookie)
			if err != nil || store.Revoke(r.Context(), credential.Value) != nil {
				return sdk.HeaderPolicy{}, errSessionUnavailable
			}
			cookie.MaxAge = -1
		}
		policy.Add = http.Header{"Set-Cookie": {cookie.String()}}
		return policy, nil
	}
}
