package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	sdk "github.com/L1ndenbaum/stellarmesh-sdk/sdk/go/gateway"
	"github.com/L1ndenbaum/stellarmesh-sdk/sdk/go/gateway/sessionauth"
)

type envelope struct {
	Code    string `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data"`
}

func respond(w http.ResponseWriter, status int, data envelope) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func NewHandler(c Config, store sessionStore, redisReady func(context.Context) error) (http.Handler, error) {
	if err := c.Validate(); err != nil {
		return nil, err
	}
	public, _ := url.Parse(c.StoragePublicURL)
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.ResponseHeaderTimeout = 30 * time.Second
	client := &http.Client{Timeout: 5 * time.Second}
	authenticator, err := sessionauth.NewAuthenticator(store)
	if err != nil {
		return nil, err
	}
	credential, err := sdk.CookieCredential(sessionCookie)
	if err != nil {
		return nil, err
	}
	routes := []sdk.Route{
		{Name: "public_api", Match: sdk.RouteMatch{ExactPaths: c.PublicPaths}, Upstream: "backend", Access: sdk.AccessPublic, MaxBodyBytes: 1 << 20},
		// 问答同步执行检索与生成，单独放宽响应头等待时间。
		{Name: "qa", Match: sdk.RouteMatch{ExactPath: "/api/v1/qa/ask", Methods: []string{"POST"}}, Upstream: "backend", Access: sdk.AccessProtected, MaxBodyBytes: 1 << 20, TimeoutProfile: "qa"},
		{Name: "api", Match: sdk.RouteMatch{PathPrefix: "/api/"}, Upstream: "backend", Access: sdk.AccessProtected, MaxBodyBytes: 1 << 20},
		// SDK 的 UploadPart 只签编号和 uploadId。入口限制单个分片的传输体积；
		// 合并前由后端检查实际分片尺寸（含末片），旧单次 PUT 使用原有整文件上限。
		{Name: "upload-part", Match: sdk.RouteMatch{
			PathPrefix: "/" + c.Bucket + "/videos/multipart/", Methods: []string{"PUT"},
		}, Upstream: "storage", Access: sdk.AccessPublic, MaxBodyBytes: min(int64(8<<20), c.UploadMaxBytes)},
		{Name: "objects", Match: sdk.RouteMatch{
			PathPrefix: "/" + c.Bucket + "/videos/", Methods: []string{"PUT", "GET", "HEAD", "OPTIONS"},
		}, Upstream: "storage", Access: sdk.AccessPublic, MaxBodyBytes: c.UploadMaxBytes},
	}
	privateHeaders := sdk.HeaderPolicy{Remove: []string{"Cookie", loginIdentityHeader}}
	csrf := http.NewCrossOriginProtection()
	return sdk.New(
		sdk.WithRoutes(routes...),
		sdk.WithAuthenticator(authenticator, credential),
		sdk.WithBeforeProxyPolicy(sdk.BeforeProxyPolicyFunc(func(_ context.Context, r *http.Request, req sdk.RequestContext) (sdk.PolicyDecision, error) {
			// 对象域使用独立的预签名授权及 CORS，Cookie 仅用于业务 API。
			return sdk.PolicyDecision{Allowed: req.Route.Upstream == "storage" || csrf.Check(r) == nil}, nil
		})),
		sdk.WithUpstreams(
			sdk.Upstream{
				Name: "backend", URL: c.BackendURL, RequestHeaders: privateHeaders,
				ResponseHeaders: sdk.HeaderPolicy{Remove: []string{loginIdentityHeader}},
				ResponseHook:    sessionResponseHook(store, c.SessionTTL, c.CookieSecure),
			},
			// SigV4 包含公网 Host 和端口，连接仍使用 RustFS 的内网地址。
			sdk.Upstream{Name: "storage", URL: c.StorageURL, Host: public.Host, RequestHeaders: privateHeaders},
		),
		sdk.WithTransport(transport),
		sdk.WithTimeoutProfiles(sdk.TimeoutProfile{Name: "qa", ResponseHeaderTimeout: 60 * time.Second}),
		sdk.WithSlogAccessLogger(sdk.SlogAccessLoggerConfig{UseRoutePath: true}),
		sdk.WithErrorResponder(sdk.ErrorResponderFunc(func(w http.ResponseWriter, _ *http.Request, e sdk.GatewayError) {
			if errors.Is(e.Cause, errSessionUnavailable) {
				w.Header().Set("Cache-Control", "no-store")
				respond(w, http.StatusServiceUnavailable, envelope{Code: "SESSION_UNAVAILABLE", Message: "会话服务暂不可用"})
				return
			}
			respond(w, e.Status, envelope{Code: "GATEWAY_" + strings.ToUpper(e.Code), Message: e.Message})
		})),
		sdk.WithHealth(sdk.HealthConfig{
			Service: "museum-gateway", CheckTimeout: 6 * time.Second,
			Readiness: sdk.ReadinessCheckerFunc(func(ctx context.Context) error {
				if err := redisReady(ctx); err != nil {
					return err
				}
				r, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(c.BackendURL, "/")+"/health/ready", nil)
				if err != nil {
					return err
				}
				response, err := client.Do(r)
				if err != nil {
					return err
				}
				defer response.Body.Close()
				_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 4096))
				if response.StatusCode != http.StatusOK {
					return fmt.Errorf("后端未就绪")
				}
				return nil
			}),
			Responder: sdk.HealthResponderFunc(func(w http.ResponseWriter, _ *http.Request, result sdk.HealthResult) {
				respond(w, http.StatusOK, envelope{Code: "SUCCESS", Message: "操作成功", Data: map[string]string{"status": "ok", "service": result.Service}})
			}),
		}),
	)
}
