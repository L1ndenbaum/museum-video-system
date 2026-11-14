package app

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/L1ndenbaum/stellarmesh-sdk/sdk/go/gateway/sessionauth"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	sdk "github.com/L1ndenbaum/stellarmesh-sdk/sdk/go/gateway"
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

// SDK 默认把 Host 改成内部上游；S3 SigV4 必须使用签名时的公网 Host。
// 仅恢复配置中的固定 Host，不能相信请求自带的转发头或任意主机名。
type storageTransport struct {
	base         http.RoundTripper
	internalHost string
	publicHost   string
}

func (t storageTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	if r.URL.Host == t.internalHost {
		r = r.Clone(r.Context())
		r.Host = t.publicHost
	}
	return t.base.RoundTrip(r)
}

func NewHandler(c Config, store sessionStore, redisReady func(context.Context) error) (http.Handler, error) {
	if err := c.Validate(); err != nil {
		return nil, err
	}
	internal, _ := url.Parse(c.StorageURL)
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
	routes := []sdk.Route{}
	for i, path := range c.PublicPaths {
		routes = append(routes, sdk.Route{
			Name: "public_" + strconv.Itoa(i), Match: sdk.RouteMatch{ExactPath: path},
			Upstream: "backend", Access: sdk.AccessPublic, MaxBodyBytes: 1 << 20,
		})
	}
	routes = append(routes,
		sdk.Route{Name: "api", Match: sdk.RouteMatch{PathPrefix: "/api/"}, Upstream: "backend", Access: sdk.AccessProtected, MaxBodyBytes: 1 << 20},
		// SDK 的 UploadPart 只签编号和 uploadId。入口限制单个分片的传输体积；
		// 合并前由后端检查实际分片尺寸（含末片），旧单次 PUT 使用原有整文件上限。
		sdk.Route{Name: "upload-part", Match: sdk.RouteMatch{
			PathPrefix: "/" + c.Bucket + "/videos/multipart/", Methods: []string{"PUT"},
		}, Upstream: "storage", Access: sdk.AccessPublic, MaxBodyBytes: min(int64(8<<20), c.UploadMaxBytes)},
		sdk.Route{Name: "objects", Match: sdk.RouteMatch{
			PathPrefix: "/" + c.Bucket + "/videos/", Methods: []string{"PUT", "GET", "HEAD", "OPTIONS"},
		}, Upstream: "storage", Access: sdk.AccessPublic, MaxBodyBytes: c.UploadMaxBytes},
	)
	backend, _ := url.Parse(c.BackendURL)
	csrf := http.NewCrossOriginProtection()
	return sdk.New(
		sdk.WithRoutes(routes...),
		sdk.WithAuthenticator(authenticator, credential),
		sdk.WithBeforeProxyPolicy(sdk.BeforeProxyPolicyFunc(func(_ context.Context, r *http.Request, req sdk.RequestContext) (sdk.PolicyDecision, error) {
			// 对象域使用独立的预签名授权及 CORS，Cookie 仅用于业务 API。
			return sdk.PolicyDecision{Allowed: req.Route.Upstream == "storage" || csrf.Check(r) == nil}, nil
		})),
		sdk.WithUpstreams(
			sdk.Upstream{Name: "backend", URL: c.BackendURL},
			sdk.Upstream{Name: "storage", URL: c.StorageURL},
		),
		sdk.WithTransport(sessionTransport{
			base: storageTransport{transport, internal.Host, public.Host}, backendHost: backend.Host,
			store: store, ttl: c.SessionTTL, secure: c.CookieSecure,
		}),
		sdk.WithSlogAccessLogger(sdk.SlogAccessLoggerConfig{}),
		sdk.WithErrorResponder(sdk.ErrorResponderFunc(func(w http.ResponseWriter, _ *http.Request, e sdk.GatewayError) {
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
