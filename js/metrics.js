import { onINP, onCLS, onLCP, onFCP, onTTFB } from "web-vitals";
export function monitor(metric) {
  for (const fn of [onINP, onCLS, onLCP, onFCP, onTTFB])
    fn(({ name, value }) => metric(name, value));
  const nav = performance.getEntriesByType("navigation")[0];
  if (nav?.loadEventEnd) metric("load", nav.loadEventEnd);
  const video = document.querySelector(".film video");
  let reported = false;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden || reported) return;
    reported = true;
    const frames = video?.getVideoPlaybackQuality?.();
    if (frames?.totalVideoFrames)
      metric(
        "dropped",
        (100 * frames.droppedVideoFrames) / frames.totalVideoFrames,
      );
  });
  const last = document.querySelector(".stories .story:last-of-type");
  if (last) {
    const observer = new MutationObserver(() => {
      if (last.classList.contains("current")) {
        metric("complete");
        observer.disconnect();
      }
    });
    observer.observe(last, { attributeFilter: ["class"] });
  }
}
