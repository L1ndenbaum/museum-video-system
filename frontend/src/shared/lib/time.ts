export const timePattern = /^\d{1,2}:\d{2}(:\d{2})?$/;

export const timeToSeconds = (time: string) => {
  const parts = time.split(":").map((part) => Number(part) || 0);
  return parts.reduce((acc, cur) => acc * 60 + cur, 0);
};

export function timestamp(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
