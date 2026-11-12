import { useState, useCallback } from "react";
import type { AppItem, ApiKey } from "@/entities/application";
import type { DemoSeed, Notify, PushActivity } from "./contracts";
import { nowLabel, hexKey } from "@/shared/lib/format";

export function useDemoApps(seed: DemoSeed, notify: Notify, pushActivity: PushActivity) {
  const [apps, setApps] = useState<AppItem[]>(seed.apps);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>(seed.apiKeys);
  const toggleApp = useCallback(
    (id: string) => {
      const target = apps.find((item) => item.id === id);
      if (!target) return;
      const nextInstalled = !target.installed;
      setApps((prev) =>
        prev.map((item) => (item.id === id ? { ...item, installed: nextInstalled } : item)),
      );
      notify(
        nextInstalled ? `已启用「${target.name}」` : `已停用「${target.name}」`,
        nextInstalled ? "success" : "info",
      );
      pushActivity(nextInstalled ? "启用了应用" : "停用了应用", target.name, "ri-apps-2-line");
    },
    [apps, notify, pushActivity],
  );

  const regenerateKey = useCallback(
    (id: string) => {
      setApiKeys((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, key: `demo_${hexKey()}`, createdAt: nowLabel().slice(0, 10) }
            : item,
        ),
      );
      notify("演示密钥已重置，不具有 API 访问权限");
    },
    [notify],
  );

  return { apps, apiKeys, toggleApp, regenerateKey };
}
