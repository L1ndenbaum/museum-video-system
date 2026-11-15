package app

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/L1ndenbaum/stellarmesh-sdk/sdk/go/gateway/sessionauth"
)

type missingSessions struct{ *sessionauth.Store }

func (missingSessions) Lookup(context.Context, string) (sessionauth.Session, bool, error) {
	return sessionauth.Session{}, false, nil
}

func TestRoutesAndSignedObjectTransport(t *testing.T) {
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Request-Id") == "" {
			t.Error("缺少请求 ID")
		}
		_, _ = io.WriteString(w, `{"code":"SUCCESS","message":"ok","data":{}}`)
	}))
	defer backend.Close()
	storage := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != "storage.example.com" {
			t.Errorf("签名 Host 被改变: %s", r.Host)
		}
		if r.URL.RawQuery != "X-Amz-Signature=test%2Bvalue&X-Amz-SignedHeaders=host" {
			t.Error("签名查询被改变")
		}
		if r.URL.EscapedPath() != "/museum-media/videos/id/a%20b" {
			t.Error("签名路径被改变")
		}
		_, _ = io.Copy(w, r.Body)
	}))
	defer storage.Close()
	handler, err := NewHandler(Config{BackendURL: backend.URL, StorageURL: storage.URL,
		StoragePublicURL: "https://storage.example.com", Bucket: "museum-media", UploadMaxBytes: 1024, PublicPaths: []string{loginPath, registerPath}}, missingSessions{}, func(context.Context) error { return nil })
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		method, path, body string
		status             int
		errorCode          string
	}{
		{"POST", "/api/v1/videos/list", "{}", 401, "GATEWAY_MISSING_CREDENTIAL"},
		// 后端返回 200 但缺少可信登录身份时，不能把上游成功响应交给浏览器。
		{"POST", loginPath, "{}", 503, "SESSION_UNAVAILABLE"},
		{"PUT", "/museum-media/videos/id/a%20b?X-Amz-Signature=test%2Bvalue&X-Amz-SignedHeaders=host", "video", 200, ""},
		{"DELETE", "/museum-media/videos/id/source", "", 404, "GATEWAY_ROUTE_NOT_FOUND"},
		{"GET", "/museum-media/", "", 404, "GATEWAY_ROUTE_NOT_FOUND"},
		{"GET", "/missing", "", 404, "GATEWAY_ROUTE_NOT_FOUND"},
		{"GET", "/health/live", "", 200, ""},
	} {
		t.Run(tc.method+tc.path, func(t *testing.T) {
			r := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, r)
			if w.Code != tc.status {
				t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
			}
			if tc.status >= 400 {
				var result map[string]any
				if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
					t.Fatal(err)
				}
				if len(result) != 3 || result["data"] != nil || result["code"] != tc.errorCode {
					t.Fatal(result)
				}
			}
		})
	}
}
