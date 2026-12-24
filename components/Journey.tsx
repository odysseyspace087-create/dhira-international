"use client";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const TOTAL = 816;

export default function Journey() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    const skip = innerWidth < 768 ? 2 : 1;
    const images: HTMLImageElement[] = [];
    let frame = 1, progress = 0;

    const draw = () => {
      for (let i = frame - ((frame - 1) % skip); i >= 1; i -= skip) {
        const img = images[i];
        if (!img?.complete || !img.naturalWidth) continue;
        const x = c.width / img.naturalWidth, y = c.height / img.naturalHeight;
        // on tall screens, show the closing logo in full
        const scale = progress > 0.93 && c.height > c.width ? x : Math.max(x, y);
        const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
        return;
      }
    };
    const resize = () => {
      const dpr = Math.min(devicePixelRatio, 2);
      c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; draw();
    };
    for (let i = 1; i <= TOTAL; i += skip) {
      images[i] = new Image();
      images[i].onload = draw;
      images[i].src = `/frames/frame_${String(i).padStart(3, "0")}.jpg`;
    }
    resize();
    addEventListener("resize", resize);
    const trigger = ScrollTrigger.create({
      trigger: section.current, start: "top top", end: "bottom bottom",
      onUpdate: (self) => {
        progress = self.progress;
        frame = Math.round(progress * (TOTAL - 1)) + 1;
        requestAnimationFrame(draw);
        bar.current!.style.width = `${progress * 100}%`;
        count.current!.textContent = String(frame + 1).padStart(3, "0");
        setStep(progress > 0.93 ? 3 : progress < 0.29 ? 0 : progress < 0.54 ? 1 : 2);
      },
    });
    return () => { trigger.kill(); removeEventListener("resize", resize); images.forEach((i) => (i.onload = null)); };
  }, []);

  const cls = (n: number) => `story${step === n ? " on" : ""}`;
  return (
    <section className="journey dark" id="journey" ref={section} aria-label="Our export journey">
      <div className="stage">
        <canvas ref={canvas} aria-hidden="true" />
        <div className="shade" />
        <p className="count mono"><span ref={count}>001</span> / {TOTAL}</p>
        <div className={cls(0)}>
          <p className="eyebrow">01 / Selected at source</p>
          <h2>Only the best<br />makes the <em>journey.</em></h2>
          <p>We source directly from India’s celebrated growing regions, choosing every lot for its aroma, colour and character.</p>
        </div>
        <div className={cls(1)}>
          <p className="eyebrow">02 / Prepared with care</p>
          <h2>Quality is not a<br />checkpoint. It’s our <em>standard.</em></h2>
          <p>Every shipment is cleaned, graded and packed to preserve the integrity your customers expect.</p>
        </div>
        <div className={`${cls(2)} right`}>
          <p className="eyebrow">03 / Ready for the world</p>
          <h2>From our floor<br />to your <em>future.</em></h2>
          <p>Documented, loaded and dispatched by an export team built for reliable global trade.</p>
          <a className="button" href="#contact">Start an enquiry</a>
        </div>
        <div className="bar"><i ref={bar} /></div>
      </div>
    </section>
  );
}
