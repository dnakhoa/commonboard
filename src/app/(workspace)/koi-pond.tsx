"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { createKoiPond, POND_HEIGHT, POND_WIDTH } from "@/lib/home/koi-pond";

/** A layer of the pond's drawn art (public/art/zen/garden/), filling the pond. */
function Layer({ name, className }: { name: string; className?: string }) {
  return (
    <Image
      src={`/art/zen/garden/${name}.svg`}
      width={POND_WIDTH}
      height={POND_HEIGHT}
      alt=""
      unoptimized
      draggable={false}
      className={className}
    />
  );
}

/**
 * The koi pond at the foot of Home's rail (globals.css, "The koi pond"): the water, then the koi
 * on a canvas of one cell per art pixel, then the banks, lily pads and blossom branch over them,
 * so a koi slips under a pad or a rock. The koi swim on their own (lib/home/koi-pond.ts), a step
 * every 80 ms while the page is showing; a click on the water sends out a ripple and brings them
 * over. With reduced motion they rest where they are, and a click still ripples once. It is
 * decoration: hidden from screen readers.
 */
export function KoiPond() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const pond = createKoiPond(Date.now());
    const image = context.createImageData(POND_WIDTH, POND_HEIGHT);
    const paint = () => {
      pond.draw();
      image.data.set(pond.pixels);
      context.putImageData(image, 0, 0);
    };
    paint();

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = still
      ? null
      : window.setInterval(() => {
          if (document.hidden) return;
          pond.step();
          paint();
        }, 80);

    const touch = (event: MouseEvent) => {
      const box = canvas.getBoundingClientRect();
      const touched = pond.touch(
        ((event.clientX - box.left) / box.width) * POND_WIDTH,
        ((event.clientY - box.top) / box.height) * POND_HEIGHT,
      );
      if (touched && still) paint();
    };
    canvas.addEventListener("click", touch);

    return () => {
      if (timer !== null) window.clearInterval(timer);
      canvas.removeEventListener("click", touch);
    };
  }, []);

  return (
    <div aria-hidden="true" className="zk">
      <Layer name="pond-water" />
      <canvas ref={canvasRef} width={POND_WIDTH} height={POND_HEIGHT} className="zk-koi" />
      <Layer name="pond-bank" className="zk-bank" />
    </div>
  );
}
