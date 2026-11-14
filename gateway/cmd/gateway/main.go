package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/L1ndenbaum/stellarmesh-sdk/sdk/go/gateway/sessionauth"
	"github.com/redis/go-redis/v9"

	"museum-video-system/gateway/internal/app"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	if err := run(); err != nil {
		slog.Error("网关退出", "error", err)
		os.Exit(1)
	}
}

func run() error {
	config, err := app.LoadConfig()
	if err != nil {
		return err
	}
	options, err := redis.ParseURL(config.RedisURL)
	if err != nil {
		return errors.New("GATEWAY_REDIS_URL 无效")
	}
	client := redis.NewClient(options)
	defer client.Close()
	store, err := sessionauth.NewStore(sessionauth.StoreConfig{Client: client, ProjectScope: "museum", MaxSessionsPerUser: 3})
	if err != nil {
		return err
	}
	handler, err := app.NewHandler(config, store, func(ctx context.Context) error { return client.Ping(ctx).Err() })
	if err != nil {
		return err
	}
	server := &http.Server{
		Addr: config.Listen, Handler: handler,
		ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 60 * time.Second,
		// 视频流式上传不使用 JSON API 的短读写超时，入口负责连接限制。
		ReadTimeout: time.Hour, WriteTimeout: time.Hour,
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	failed := make(chan error, 1)
	go func() { failed <- server.ListenAndServe() }()
	select {
	case err := <-failed:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
		return nil
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		return server.Shutdown(shutdown)
	}
}
