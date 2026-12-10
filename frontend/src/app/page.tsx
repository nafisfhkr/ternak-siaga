"use client";

import { useEffect, useRef } from "react";

const VIDEO_URL =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260328_083109_283f3553-e28f-428b-a723-d639c617eb2b.mp4";

const FADE_DURATION = 0.5;

const NAV_ITEMS = [
  { label: "Home", href: "#home", active: true },
  { label: "Studio", href: "#studio", active: false },
  { label: "About", href: "#about", active: false },
  { label: "Journal", href: "#journal", active: false },
  { label: "Reach Us", href: "#reach-us", active: false },
] as const;

export default function Home() {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let rafId = 0;
    let restartTimer: number | null = null;
    let isRestarting = false;

    const updateOpacity = () => {
      if (!isRestarting && video.duration && Number.isFinite(video.duration)) {
        const { currentTime, duration } = video;
        let opacity = 1;

        if (currentTime < FADE_DURATION) {
          opacity = Math.max(0, Math.min(1, currentTime / FADE_DURATION));
        } else if (duration - currentTime < FADE_DURATION) {
          opacity = Math.max(
            0,
            Math.min(1, (duration - currentTime) / FADE_DURATION)
          );
        }

        video.style.opacity = opacity.toFixed(3);
      }

      rafId = window.requestAnimationFrame(updateOpacity);
    };

    const handleEnded = () => {
      isRestarting = true;
      video.style.opacity = "0";
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
      }
      restartTimer = window.setTimeout(() => {
        video.currentTime = 0;
        isRestarting = false;
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {});
        }
      }, 100);
    };

    video.addEventListener("ended", handleEnded);
    const initialPlay = video.play();
    if (initialPlay && typeof initialPlay.catch === "function") {
      initialPlay.catch(() => {});
    }
    rafId = window.requestAnimationFrame(updateOpacity);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
      }
      video.removeEventListener("ended", handleEnded);
    };
  }, []);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#FFFFFF]">
      {/* Background Video Layer (z-0) */}
      <div
        className="pointer-events-none absolute z-0"
        style={{ inset: "auto 0 0 0", top: "300px" }}
        aria-hidden="true"
      >
        <video
          ref={videoRef}
          src={VIDEO_URL}
          autoPlay
          muted
          playsInline
          preload="auto"
          className="h-full w-full object-cover"
          style={{ opacity: 0 }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-transparent to-background" />
      </div>

      {/* Navigation Bar (z-10) */}
      <header className="relative z-10 w-full">
        <nav
          aria-label="Primary"
          className="mx-auto flex max-w-7xl items-center justify-between px-8 py-6"
        >
          <a
            href="#home"
            className="font-serif text-3xl tracking-tight text-[#000000]"
          >
            Aethera
            <sup className="ml-0.5 text-sm align-super">®</sup>
          </a>

          <ul className="hidden items-center gap-8 md:flex">
            {NAV_ITEMS.map((item) => (
              <li key={item.label}>
                <a
                  href={item.href}
                  className={`text-sm transition-colors hover:text-[#000000] ${
                    item.active ? "text-[#000000]" : "text-[#6F6F6F]"
                  }`}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>

          <button
            type="button"
            className="cursor-pointer rounded-full bg-[#000000] px-6 py-2.5 text-sm text-[#FFFFFF] transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
          >
            Begin Journey
          </button>
        </nav>
      </header>

      {/* Hero Section (z-10) */}
      <main
        id="home"
        className="relative z-10 flex flex-col items-center justify-center px-6 pb-40 text-center"
        style={{ paddingTop: "calc(8rem - 75px)" }}
      >
        <h1
          className="animate-fade-rise max-w-7xl font-serif text-5xl font-normal text-[#000000] sm:text-7xl md:text-8xl"
          style={{ lineHeight: 0.95, letterSpacing: "-2.46px" }}
        >
          Beyond <em className="italic text-[#6F6F6F]">silence,</em> we build{" "}
          <em className="italic text-[#6F6F6F]">the eternal.</em>
        </h1>

        <p className="animate-fade-rise-delay mt-8 max-w-2xl text-base leading-relaxed text-[#6F6F6F] sm:text-lg">
          Building platforms for brilliant minds, fearless makers, and
          thoughtful souls. Through the noise, we craft digital havens for deep
          work and pure flows.
        </p>

        <button
          type="button"
          className="animate-fade-rise-delay-2 mt-12 cursor-pointer rounded-full bg-[#000000] px-14 py-5 text-base text-[#FFFFFF] transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
        >
          Begin Journey
        </button>
      </main>
    </div>
  );
}
