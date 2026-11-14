package app

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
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

// 此 transport 只处理受信后端成功响应；对象存储走原有 SigV4 转发路径。
type sessionTransport struct {
	base        http.RoundTripper
	backendHost string
	store       sessionStore
	ttl         time.Duration
	secure      bool
}

func (t sessionTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	out := r.Clone(r.Context())
	out.Header.Del("Cookie")
	out.Header.Del(loginIdentityHeader)
	resp, err := t.base.RoundTrip(out)
	if err != nil || out.URL.Host != t.backendHost {
		return resp, err
	}
	userID := resp.Header.Get(loginIdentityHeader)
	resp.Header.Del(loginIdentityHeader)
	if r.Method != http.MethodPost || (r.URL.Path != loginPath && r.URL.Path != logoutPath) {
		return resp, nil
	}
	resp.Header.Set("Cache-Control", "no-store")
	if resp.StatusCode != http.StatusOK {
		return resp, nil
	}
	cookie := &http.Cookie{Name: sessionCookie, Path: "/api/", HttpOnly: true, Secure: t.secure, SameSite: http.SameSiteLaxMode}
	switch r.URL.Path {
	case loginPath:
		if userID == "" {
			return sessionFailure(resp), nil
		}
		session, err := t.store.Create(r.Context(), sessionauth.CreateOptions{Identity: sdk.Identity{UserID: userID}, TTL: t.ttl})
		if err != nil {
			return sessionFailure(resp), nil
		}
		cookie.Value, cookie.Expires = session.ID, session.ExpiresAt
	case logoutPath:
		credential, err := r.Cookie(sessionCookie)
		if err != nil || t.store.Revoke(r.Context(), credential.Value) != nil {
			return sessionFailure(resp), nil
		}
		cookie.MaxAge = -1
	}
	resp.Header.Add("Set-Cookie", cookie.String())
	return resp, nil
}

func sessionFailure(resp *http.Response) *http.Response {
	resp.Body.Close()
	body, _ := json.Marshal(envelope{Code: "SESSION_UNAVAILABLE", Message: "会话服务暂不可用"})
	return &http.Response{
		StatusCode: http.StatusServiceUnavailable, Header: http.Header{"Content-Type": {"application/json"}, "Cache-Control": {"no-store"}},
		Body: io.NopCloser(strings.NewReader(string(body))), ContentLength: int64(len(body)), Request: resp.Request,
	}
}
