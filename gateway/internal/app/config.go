package app

import (
	"fmt"
	"net/url"
	"os"
	"path"
	"regexp"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	Listen           string
	RedisURL         string
	SessionTTL       time.Duration
	CookieSecure     bool
	PublicPaths      []string
	BackendURL       string
	StorageURL       string
	StoragePublicURL string
	Bucket           string
	UploadMaxBytes   int64
}

func LoadConfig() (Config, error) {
	size, err := strconv.ParseInt(env("MUSEUM_UPLOAD_MAX_BYTES", "2147483648"), 10, 64)
	if err != nil || size <= 0 || size > 5*1024*1024*1024 {
		return Config{}, fmt.Errorf("MUSEUM_UPLOAD_MAX_BYTES 必须介于 1 和 5 GiB")
	}
	ttl, err := time.ParseDuration(env("GATEWAY_SESSION_TTL", "24h"))
	if err != nil || ttl < time.Second {
		return Config{}, fmt.Errorf("GATEWAY_SESSION_TTL 必须为至少一秒的时间段")
	}
	secure, err := strconv.ParseBool(env("GATEWAY_COOKIE_SECURE", "true"))
	if err != nil {
		return Config{}, fmt.Errorf("GATEWAY_COOKIE_SECURE 必须是布尔值")
	}
	paths := strings.Split(env("GATEWAY_PUBLIC_PATHS", loginPath+","+registerPath), ",")
	for i := range paths {
		paths[i] = strings.TrimSpace(paths[i])
	}
	c := Config{
		RedisURL:         env("GATEWAY_REDIS_URL", "redis://redis:6379/0"),
		SessionTTL:       ttl,
		CookieSecure:     secure,
		PublicPaths:      paths,
		Listen:           env("GATEWAY_LISTEN", ":8080"),
		BackendURL:       env("BACKEND_URL", "http://localhost:8000"),
		StorageURL:       env("MUSEUM_STORAGE_ENDPOINT", "http://localhost:9000"),
		StoragePublicURL: env("MUSEUM_STORAGE_PUBLIC_ENDPOINT", "http://localhost:18081"),
		Bucket:           env("MUSEUM_STORAGE_BUCKET", "museum-media"),
		UploadMaxBytes:   size,
	}
	return c, c.Validate()
}

func (c Config) Validate() error {
	seen := map[string]bool{}
	for _, p := range c.PublicPaths {
		if !strings.HasPrefix(p, "/api/") || path.Clean(p) != p || strings.ContainsAny(p, "*?#%\\") || seen[p] {
			return fmt.Errorf("GATEWAY_PUBLIC_PATHS 需要互不重复的 /api/ 下的完整路径")
		}
		seen[p] = true
	}
	if !seen[loginPath] || !seen[registerPath] {
		return fmt.Errorf("登录、注册路径必须在白名单中")
	}
	if seen[logoutPath] || seen["/api/v1/auth/me"] {
		return fmt.Errorf("退出和当前账号接口需要已认证会话")
	}
	for _, raw := range []string{c.BackendURL, c.StorageURL, c.StoragePublicURL} {
		u, err := url.Parse(raw)
		if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") ||
			(u.Path != "" && u.Path != "/") || u.RawQuery != "" || u.Fragment != "" || u.User != nil {
			return fmt.Errorf("上游和签名地址必须是 HTTP(S) origin")
		}
	}
	if !regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$`).MatchString(c.Bucket) {
		return fmt.Errorf("对象存储桶名称无效")
	}
	return nil
}

func env(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return fallback
}
