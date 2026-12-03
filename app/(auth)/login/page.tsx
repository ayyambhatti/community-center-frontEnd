import React from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import LoginForm from "@/components/auth/LoginForm";
import LanguageSwitcher from "@/components/common/LanguageSwitcher";
import { getSessionPayload } from "@/lib/api/backend";

export const metadata: Metadata = {
  title: "Login · Haji Mohamed Yunus Valibhoy Community Centre",
  description: "Community Centre Management System - Dhari, Gujarat, India",
};

export default async function LoginPage() {
  const session = await getSessionPayload();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <div
      style={{ backgroundColor: "#FAF5EB" }}
      className="relative w-full min-h-screen overflow-x-clip font-sans select-none"
    >
      {/* =========================================================================
          DESKTOP VIEW (>= 1024px): 50/50 Dual Canvas with Flowing Gold Wave
          ========================================================================= */}
      <div className="hidden lg:flex relative w-full min-h-screen items-stretch">
        {/* Background SVG Layer */}
        <div className="absolute inset-0 w-full h-full pointer-events-none z-0">
          <svg
            viewBox="0 0 1440 900"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full object-cover"
            preserveAspectRatio="none"
          >
            <defs>
              {/* Deep Royal Navy Gradient */}
              <linearGradient id="navyBgGradient" x1="0%" y1="0%" x2="60%" y2="100%">
                <stop offset="0%" stopColor="#041535" />
                <stop offset="35%" stopColor="#072254" />
                <stop offset="70%" stopColor="#0A2C68" />
                <stop offset="100%" stopColor="#021028" />
              </linearGradient>

              {/* Metallic Gold Ribbon Gradient */}
              <linearGradient id="goldRibbonGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#C9971C" />
                <stop offset="15%" stopColor="#F7E6A9" />
                <stop offset="45%" stopColor="#E2B544" />
                <stop offset="70%" stopColor="#FFF2BF" />
                <stop offset="88%" stopColor="#C9971C" />
                <stop offset="100%" stopColor="#8A6510" />
              </linearGradient>

              {/* Bright Center Highlight for Gold Ribbon */}
              <linearGradient id="goldCenterHighlight" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFF9E3" />
                <stop offset="50%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#FFE79A" />
              </linearGradient>

              {/* Soft Cream Right Side Gradient */}
              <linearGradient id="creamBgGradient" x1="50%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FAF5EB" />
                <stop offset="50%" stopColor="#F6EFE2" />
                <stop offset="100%" stopColor="#F2E8D8" />
              </linearGradient>

              {/* Bottom-left Silky Navy Sapphire Sheen */}
              <linearGradient id="bottomLeftSheen" x1="0%" y1="100%" x2="80%" y2="20%">
                <stop offset="0%" stopColor="#0E4AA8" stopOpacity="0.55" />
                <stop offset="50%" stopColor="#082A6E" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#021028" stopOpacity="0" />
              </linearGradient>

              {/* Top-right Soft Gold Flares */}
              <linearGradient id="topRightFlare" x1="100%" y1="0%" x2="40%" y2="50%">
                <stop offset="0%" stopColor="#E8D5B0" stopOpacity="0.5" />
                <stop offset="50%" stopColor="#F4E8D3" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#FAF5EB" stopOpacity="0" />
              </linearGradient>

            </defs>

            {/* 1. Base Cream Canvas */}
            <rect width="1440" height="900" fill="url(#creamBgGradient)" />

            {/* 2. Top-right Subtle Golden Fluid Waves */}
            <path
              d="M1000,0 C1140,80 1300,220 1440,360 L1440,0 Z"
              fill="url(#topRightFlare)"
            />
            <path
              d="M1080,0 C1200,90 1340,210 1440,320"
              stroke="#DEC797"
              strokeWidth="2.5"
              strokeOpacity="0.45"
              fill="none"
            />
            <path
              d="M1160,0 C1260,80 1380,170 1440,250"
              stroke="#E9D5AA"
              strokeWidth="1.5"
              strokeOpacity="0.55"
              fill="none"
            />

            {/* 3. Left Navy Area with S-Curve Edge (soft layered shadow, no SVG filter box clipping) */}
            <path
              d="M718,0 C698,140 668,270 678,400 C688,510 748,590 778,680 C798,750 768,840 713,900 L0,900 L0,0 Z"
              fill="#021028"
              fillOpacity="0.16"
            />
            <path
              d="M0,0 L710,0 C690,140 660,270 670,400 C680,510 740,590 770,680 C790,750 760,840 705,900 L0,900 Z"
              fill="url(#navyBgGradient)"
            />

            {/* 4. Bottom-left Silk Sapphire Glow & Lines */}
            <path
              d="M0,560 C180,630 360,730 500,900 L0,900 Z"
              fill="url(#bottomLeftSheen)"
            />
            <path
              d="M0,560 C180,630 360,730 500,900"
              stroke="#E2B544"
              strokeWidth="1.5"
              strokeOpacity="0.35"
              fill="none"
            />
            <path
              d="M0,670 C150,720 290,800 400,900"
              stroke="#3B82F6"
              strokeWidth="1.5"
              strokeOpacity="0.28"
              fill="none"
            />

            {/* 5. Main Flowing Golden Ribbon (The dividing wave) */}
            <path
              d="M714,0 C694,140 664,270 674,400 C684,510 744,590 774,680 C794,750 764,840 709,900"
              stroke="#6B4B0A"
              strokeWidth="22"
              strokeLinecap="round"
              strokeOpacity="0.24"
              fill="none"
            />

            <path
              d="M710,0 C690,140 660,270 670,400 C680,510 740,590 770,680 C790,750 760,840 705,900"
              stroke="url(#goldRibbonGradient)"
              strokeWidth="16"
              strokeLinecap="round"
              fill="none"
            />

            <path
              d="M710,0 C690,140 660,270 670,400 C680,510 740,590 770,680 C790,750 760,840 705,900"
              stroke="url(#goldCenterHighlight)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeOpacity="0.95"
              fill="none"
            />

            <path
              d="M722,0 C702,140 672,270 682,400 C692,510 752,590 782,680 C802,750 772,840 717,900"
              stroke="#E2B544"
              strokeWidth="1.5"
              strokeOpacity="0.5"
              fill="none"
            />
          </svg>
        </div>

        {/* LEFT BRANDING HALF (48% width): Centered inside navy area */}
        <section
          aria-label="Community Centre Information"
          className="relative z-10 w-[48%] shrink-0 flex flex-col items-center justify-center p-6 xl:p-12 text-center"
        >
          {/* Logo with warm radial golden aura */}
          <div className="relative flex items-center justify-center shrink-0">
            <div
              style={{
                width: "clamp(170px, 18vw, 260px)",
                height: "clamp(170px, 18vw, 260px)",
                borderRadius: "50%",
                background: "radial-gradient(circle, rgba(226,181,68,0.22) 0%, transparent 70%)",
                position: "absolute",
                pointerEvents: "none",
              }}
              aria-hidden="true"
            />
            <Image
              src="/logo.png"
              alt="Haji Mohamed Yunus Valibhoy Community Centre logo"
              width={210}
              height={210}
              unoptimized
              priority
              className="rounded-full object-contain select-none w-[clamp(130px,14vw,210px)] h-[clamp(130px,14vw,210px)]"
              style={{ filter: "drop-shadow(0 14px 34px rgba(0,0,0,0.42))" }}
            />
          </div>

          {/* Heading: Haji Mohamed Yunus Valibhoy Community Centre */}
          <h1
            translate="no"
            className="notranslate"
            style={{
              color: "#FFFFFF",
              fontSize: "clamp(20px, 2.1vw, 30px)",
              fontWeight: 800,
              lineHeight: 1.25,
              marginTop: "20px",
              fontFamily: "var(--font-poppins), 'Poppins', sans-serif",
              letterSpacing: "-0.01em",
              textShadow: "0 2px 8px rgba(0,0,0,0.35)",
            }}
          >
            <span>Haji Mohamed Yunus Valibhoy</span>
            <br />
            <span>Community Centre</span>
          </h1>

          {/* Gold Diamond Ornament Divider */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "clamp(150px, 16vw, 240px)",
              margin: "14px 0",
            }}
            aria-hidden="true"
          >
            <div style={{ flex: 1, height: "1.5px", backgroundColor: "#E2B544" }} />
            <div
              style={{
                width: "9px",
                height: "9px",
                backgroundColor: "#E2B544",
                transform: "rotate(45deg)",
                margin: "0 10px",
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, height: "1.5px", backgroundColor: "#E2B544" }} />
          </div>

          {/* Gujarati Heading: હાજી મોહમ્મદ યુનુસ વલીભોય કોમ્યુનિટી સેન્ટર */}
          <h2
            lang="gu"
            style={{
              color: "#F5C444",
              fontSize: "clamp(16px, 1.65vw, 23px)",
              fontWeight: 700,
              lineHeight: 1.35,
              fontFamily: "var(--font-gujarati), 'Noto Sans Gujarati', sans-serif",
              textShadow: "0 2px 8px rgba(0,0,0,0.35)",
            }}
            className="notranslate"
          >
            <span>હાજી મોહમ્મદ યુનુસ વલીભોય</span>
            <br />
            <span>કોમ્યુનિટી સેન્ટર</span>
          </h2>

          {/* Subtitle: Serving Humanity · Dhari, Gujarat, India */}
          <p
            style={{
              color: "rgba(255, 255, 255, 0.85)",
              fontSize: "clamp(12px, 1vw, 13.5px)",
              fontWeight: 400,
              marginTop: "10px",
              letterSpacing: "0.02em",
            }}
          >
            Serving Humanity · Dhari, Gujarat, India
          </p>
        </section>

        {/* RIGHT SIGN IN HALF (52% width): Centered floating card over cream */}
        <section
          aria-label="Sign In"
          className="relative z-10 w-[52%] flex flex-col items-center justify-center pt-16 pb-8 px-6 xl:px-10"
        >
          <div className="absolute top-5 right-6 z-20">
            <LanguageSwitcher variant="light" />
          </div>
          <div className="w-full flex justify-center">
            <LoginForm />
          </div>
        </section>
      </div>

      {/* =========================================================================
          MOBILE / TABLET LAYOUT (< 1024px): Top Navy Banner + Wave + Card (Reduced Spacing)
          ========================================================================= */}
      <div
        style={{ backgroundColor: "#FAF5EB" }}
        className="lg:hidden flex flex-col min-h-screen w-full select-none"
      >
        {/* Top Navy Section with Branding and Curved Golden Wave */}
        <div
          style={{
            backgroundColor: "#0B2A5B",
            backgroundImage:
              "radial-gradient(ellipse at top, #123B7C 0%, #0B2A5B 60%, #041533 100%)",
          }}
          className="relative w-full pt-2.5 pb-10 sm:pt-3.5 sm:pb-12 px-3 text-center overflow-hidden"
        >
          <div className="relative z-20 flex justify-end mb-1.5">
            <LanguageSwitcher variant="dark" compact />
          </div>

          {/* Bottom Curved Golden Wave to Cream */}
          <div className="absolute -bottom-[1px] left-0 w-full overflow-hidden leading-none z-0">
            <svg
              viewBox="0 0 1440 120"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="relative block w-full h-[36px] sm:h-[48px]"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="mobileGoldRibbon" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#C9971C" />
                  <stop offset="35%" stopColor="#F7E6A9" />
                  <stop offset="70%" stopColor="#E2B544" />
                  <stop offset="100%" stopColor="#C9971C" />
                </linearGradient>
              </defs>
              <path
                d="M0,45 Q720,115 1440,45 L1440,120 L0,120 Z"
                fill="#FAF5EB"
              />
              <path
                d="M0,45 Q720,115 1440,45"
                stroke="url(#mobileGoldRibbon)"
                strokeWidth="5"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
          </div>

          {/* Content inside top banner (Centered & Spacing Reduced) */}
          <div className="relative z-10 flex flex-col items-center">
            {/* Centered Logo */}
            <div className="relative shrink-0 flex items-center justify-center">
              <Image
                src="/logo.png"
                alt="Haji Mohamed Yunus Valibhoy Community Centre logo"
                width={84}
                height={84}
                unoptimized
                priority
                className="rounded-full object-contain select-none w-[76px] h-[76px] sm:w-[84px] sm:h-[84px]"
                style={{ filter: "drop-shadow(0 8px 20px rgba(0,0,0,0.35))" }}
              />
            </div>

            {/* English Title */}
            <h1
              translate="no"
              className="notranslate"
              style={{
                color: "#FFFFFF",
                fontSize: "17px",
                fontWeight: 800,
                lineHeight: 1.2,
                marginTop: "7px",
                fontFamily: "var(--font-poppins), 'Poppins', sans-serif",
              }}
            >
              <span>Haji Mohamed Yunus Valibhoy</span>
              <br />
              <span>Community Centre</span>
            </h1>

            {/* Diamond Divider */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: "130px",
                margin: "5px 0",
              }}
              aria-hidden="true"
            >
              <div style={{ flex: 1, height: "1px", backgroundColor: "#E2B544" }} />
              <div
                style={{
                  width: "6px",
                  height: "6px",
                  backgroundColor: "#E2B544",
                  transform: "rotate(45deg)",
                  margin: "0 6px",
                  flexShrink: 0,
                }}
              />
              <div style={{ flex: 1, height: "1px", backgroundColor: "#E2B544" }} />
            </div>

            {/* Gujarati Title */}
            <h2
              lang="gu"
              style={{
                color: "#F5C444",
                fontSize: "14px",
                fontWeight: 700,
                lineHeight: 1.25,
                fontFamily: "var(--font-gujarati), 'Noto Sans Gujarati', sans-serif",
              }}
              className="notranslate"
            >
              <span>હાજી મોહમ્મદ યુનુસ વલીભોય</span>
              <br />
              <span>કોમ્યુનિટી સેન્ટર</span>
            </h2>

            {/* Motto */}
            <p
              style={{
                color: "rgba(255, 255, 255, 0.85)",
                fontSize: "10.5px",
                marginTop: "4px",
              }}
            >
              Serving Humanity · Dhari, Gujarat, India
            </p>
          </div>
        </div>

        {/* Card Section on Mobile with Overlap onto Wave */}
        <div className="relative -mt-6 sm:-mt-8 px-3.5 pb-4 flex items-center justify-center z-10">
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
