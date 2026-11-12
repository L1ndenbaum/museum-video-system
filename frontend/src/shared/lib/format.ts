export const formatDuration = (seconds: number) => {
  const safe = Math.max(0, Math.round(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export const nowLabel = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const hexKey = (length = 16) => {
  const chars = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
};

export const timeToSeconds = (time: string) => {
  const parts = time.split(":").map((part) => Number(part) || 0);
  return parts.reduce((acc, cur) => acc * 60 + cur, 0);
};

export const maskKey = (key: string) => {
  if (key.length <= 14) return key;
  return `${key.slice(0, 12)}${"•".repeat(8)}${key.slice(-4)}`;
};
