// 仅保留工作台内部目的地，登录后可回到原始深链。
export function workbenchTarget(value: string | null) {
  const url = new URL("/workbench", window.location.origin);
  if (!value?.startsWith("/workbench") || value.includes("\\")) return url.pathname;
  const target = new URL(value, url);
  return target.pathname === "/workbench" || target.pathname.startsWith("/workbench/")
    ? target.pathname + target.search + target.hash
    : url.pathname;
}

export function loginLocation() {
  const next = window.location.pathname + window.location.search + window.location.hash;
  return "/login?" + new URLSearchParams({ next: workbenchTarget(next) });
}

// 广播变更时间通知其他标签页丢弃账号缓存，凭据始终由浏览器管理。
export const sessionChangeKey = "museum.account.changed";
export function leaveAccountPage(destination: string) {
  try {
    localStorage.setItem(sessionChangeKey, String(Date.now()));
  } catch {
    // 浏览器禁用本地存储时，当前标签页仍可正常完成登录或退出。
  }
  window.location.replace(destination);
}
