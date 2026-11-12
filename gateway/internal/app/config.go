package app

import (
	"fmt"
	"net/url"
	"os"
	"regexp"
	"strconv"
)

type Config struct {
	Listen           string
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
	c := Config{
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
