export function swipe(dx: number, dy: number, width: number, height: number) {
  if (Math.abs(dx) > Math.abs(dy))
    return Math.abs(dx) < width * 0.2 ? "stay" : dx > 0 ? "apply" : "skip";
  return Math.abs(dy) < height * 0.1 ? "stay" : dy < 0 ? "next" : "previous";
}

export function applicationConsent(anonymous: boolean) {
  return { consent: true, anonymous, share_identity: !anonymous };
}
