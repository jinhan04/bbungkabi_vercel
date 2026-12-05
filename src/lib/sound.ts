// 효과음. 설정에서 끄면 재생하지 않습니다.
export function playSound(name: string) {
  if (typeof window === "undefined") return;
  if ((globalThis as { __bbkSound?: boolean }).__bbkSound === false) return;
  const audio = new Audio(`/sounds/${name}`);
  audio.volume = 0.6;
  audio.play().catch(() => {});
}
