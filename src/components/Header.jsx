// src/components/Header.jsx

import React, { useEffect, useId, useMemo, useRef, useState } from "react";

import styled, { css } from "styled-components";

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

import { Link } from "react-router-dom";

import bgVideo from "../assets/skippingrope.mp4";

/* =========================
   Default content
========================= */

const DEFAULT_HEADER_DATA = {
  kicker: "KNOCKOUTCODES • ELITE BOXING SYSTEM",

  title: "Train Clean.",

  rotatingWords: [
    "Hit Harder.",
    "Move Smarter.",
    "Defend Better.",
    "Build Fight IQ.",
  ],

  subtitle:
    "A premium boxing training system for beginners, intermediate fighters, advanced athletes, and complete fight-camp preparation.",

  ctas: [
    {
      label: "START YOUR FIGHT CAMP →",
      to: "/fight-camp",
    },
    {
      label: "JOIN THE ELITE COURSE →",
      to: "/courses",
    },
    {
      label: "GRAB THE E-BOOK →",
      to: "/ebooks",
    },
  ],
};

const TRAINING_LEVELS = [
  {
    title: "Beginner",
    description: "Stance, jab, balance, guard",
  },
  {
    title: "Intermediate",
    description: "Combos, defense, counters",
  },
  {
    title: "Advanced",
    description: "Angles, feints, traps",
  },
  {
    title: "Complete",
    description: "Full system + fight camp",
  },
];

const FALLBACK_WORDS = ["Start Winning."];

/* =========================
   Main hero component
========================= */

const Header = ({ headerData }) => {
  const titleId = useId();

  const videoRef = useRef(null);

  const prefersReducedMotion = useReducedMotion();

  const [motionPreference, setMotionPreference] = useState(null);

  const motionEnabled = motionPreference ?? !prefersReducedMotion;

  const data = useMemo(
    () => ({
      ...DEFAULT_HEADER_DATA,
      ...(headerData || {}),
    }),
    [headerData],
  );

  const ctas = Array.isArray(data.ctas)
    ? data.ctas.filter(
        (item) => item && typeof item.label === "string" && item.to,
      )
    : DEFAULT_HEADER_DATA.ctas;

  /* =========================
     Video playback
  ========================= */

  useEffect(() => {
    const video = videoRef.current;

    if (!video) return;

    if (motionEnabled) {
      const playback = video.play();

      playback?.catch(() => {
        // Preserve the background if autoplay is blocked.
      });
    } else {
      video.pause();
    }
  }, [motionEnabled]);

  const toggleMotion = () => {
    setMotionPreference(!motionEnabled);
  };

  return (
    <Section aria-labelledby={titleId}>
      {/* Cinematic background video */}

      <VideoLayer aria-hidden="true">
        <video
          ref={videoRef}
          src={bgVideo}
          autoPlay={motionEnabled}
          muted
          loop
          playsInline
          preload="metadata"
        />
      </VideoLayer>

      <Overlay aria-hidden="true" />

      <AmbientLight aria-hidden="true" />

      <Shell>
        <HeroTop>
          <Kicker>
            <KickerLine aria-hidden="true" />

            {data.kicker}
          </Kicker>

          <MotionToggle type="button" onClick={toggleMotion}>
            <span aria-hidden="true">{motionEnabled ? "Ⅱ" : "▶"}</span>

            {motionEnabled ? "Pause motion" : "Play motion"}
          </MotionToggle>
        </HeroTop>

        {/* Main headline */}

        <HeroCopy>
          <Title id={titleId}>
            <TitleBase>{data.title}</TitleBase>

            <RotatingWord words={data.rotatingWords} enabled={motionEnabled} />
          </Title>

          <Subtitle>{data.subtitle}</Subtitle>
        </HeroCopy>

        {/* Training progression */}

        <LevelGrid aria-label="Boxing training levels">
          {TRAINING_LEVELS.map((level) => (
            <LevelCard key={level.title}>
              <LevelTitle>{level.title}</LevelTitle>

              <LevelDescription>{level.description}</LevelDescription>
            </LevelCard>
          ))}
        </LevelGrid>

        {/* Action buttons */}

        <CTAWrap>
          {ctas.map((cta, index) => (
            <CTA
              key={`${index}-${String(cta.to)}`}
              to={cta.to}
              $variant={
                index === 0 ? "primary" : index === 1 ? "secondary" : "tertiary"
              }
            >
              <CTALabel>{cta.label.replace(/\s*→\s*$/, "")}</CTALabel>

              <CTAArrow aria-hidden="true">→</CTAArrow>
            </CTA>
          ))}

          <CTA to="/curriculum" $variant="outline">
            <CTALabel>SEE THE FULL CURRICULUM</CTALabel>

            <CTAArrow aria-hidden="true">→</CTAArrow>
          </CTA>
        </CTAWrap>
      </Shell>
    </Section>
  );
};

/* =========================
   Rotating headline
========================= */

function RotatingWord({ words = [], enabled = true, interval = 2700 }) {
  const safeWords = useMemo(() => {
    if (!Array.isArray(words)) {
      return FALLBACK_WORDS;
    }

    const filtered = words.filter(
      (word) => typeof word === "string" && word.trim().length > 0,
    );

    return filtered.length ? filtered : FALLBACK_WORDS;
  }, [words]);

  const [index, setIndex] = useState(0);

  const activeIndex = index % safeWords.length;

  useEffect(() => {
    if (!enabled || safeWords.length < 2) {
      return;
    }

    const timer = window.setInterval(() => {
      setIndex((previous) => (previous + 1) % safeWords.length);
    }, interval);

    return () => window.clearInterval(timer);
  }, [enabled, interval, safeWords.length]);

  return (
    <>
      <ScreenReaderText>{safeWords.join(" ")}</ScreenReaderText>

      <WordStage aria-hidden="true">
        {/* Reserve space to prevent headline layout shifts. */}

        {safeWords.map((word, i) => (
          <SizingWord key={`${word}-${i}`}>{word}</SizingWord>
        ))}

        <AnimatePresence mode="wait" initial={false}>
          <AnimatedWord
            key={`${safeWords[activeIndex]}-${activeIndex}`}
            initial={enabled ? { y: 16, opacity: 0 } : false}
            animate={{
              y: 0,
              opacity: 1,
            }}
            exit={enabled ? { y: -16, opacity: 0 } : { opacity: 1 }}
            transition={{
              duration: enabled ? 0.35 : 0,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <GradientWord>{safeWords[activeIndex]}</GradientWord>
          </AnimatedWord>
        </AnimatePresence>
      </WordStage>
    </>
  );
}

export default Header;

/* =========================
   Main hero section
========================= */

const Section = styled.section`
  position: relative;

  isolation: isolate;

  overflow: hidden;

  display: grid;
  align-items: center;

  min-height: clamp(650px, 84vh, 920px);
  min-height: clamp(650px, 84svh, 920px);

  background: ${({ theme }) => theme.colors.darkBrown};

  color: ${({ theme }) => theme.colors.ivory};

  @media (max-width: 760px) {
    min-height: auto;
  }
`;

/* =========================
   Background video
========================= */

const VideoLayer = styled.div`
  position: absolute;
  inset: 0;

  z-index: -3;

  overflow: hidden;

  background: linear-gradient(145deg, #3d261a, #2f1b12, #1c100b);

  video {
    display: block;

    width: 100%;
    height: 100%;

    object-fit: cover;
    object-position: 65% center;
  }

  @media (max-width: 760px) {
    video {
      object-position: center;
    }
  }
`;

/* =========================
   Cinematic brown overlay
========================= */

const Overlay = styled.div`
  position: absolute;
  inset: 0;

  z-index: -2;

  pointer-events: none;

  background:
    linear-gradient(
      90deg,
      rgba(28, 16, 11, 0.96) 0%,
      rgba(47, 27, 18, 0.89) 32%,
      rgba(47, 27, 18, 0.53) 64%,
      rgba(28, 16, 11, 0.32) 100%
    ),
    linear-gradient(
      0deg,
      #2f1b12 0%,
      rgba(47, 27, 18, 0.82) 18%,
      transparent 65%
    );

  @media (max-width: 760px) {
    background:
      linear-gradient(135deg, rgba(28, 16, 11, 0.9), rgba(47, 27, 18, 0.68)),
      linear-gradient(0deg, #2f1b12, transparent 70%);
  }
`;

const AmbientLight = styled.div`
  position: absolute;
  inset: 0;

  z-index: -1;

  pointer-events: none;

  background:
    radial-gradient(
      ellipse at 90% 5%,
      rgba(185, 135, 91, 0.2),
      transparent 42%
    ),
    radial-gradient(
      ellipse at 8% 30%,
      rgba(214, 182, 159, 0.06),
      transparent 45%
    );
`;

/* =========================
   Hero layout
========================= */

const Shell = styled.div`
  position: relative;

  width: 100%;

  max-width: ${({ theme }) => theme.layout.max};

  margin: 0 auto;

  padding: clamp(52px, 6vw, 88px) clamp(16px, 3vw, 28px) clamp(40px, 5vw, 70px);

  display: grid;
  gap: clamp(22px, 3vw, 34px);

  @media (max-width: 760px) {
    padding-top: 42px;
    padding-bottom: 38px;

    gap: 23px;
  }
`;

const HeroTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;

  flex-wrap: wrap;

  gap: 14px;
`;

/* =========================
   Brand kicker
========================= */

const Kicker = styled.div`
  display: inline-flex;
  align-items: center;

  gap: 10px;

  color: ${({ theme }) => theme.colors.champagne};

  font-size: clamp(0.66rem, 1vw, 0.77rem);

  font-weight: 750;

  letter-spacing: 0.14em;
  text-transform: uppercase;

  line-height: 1.6;
`;

const KickerLine = styled.span`
  width: 26px;
  height: 2px;

  flex-shrink: 0;

  border-radius: 999px;

  background: ${({ theme }) => theme.gradients.bronze};

  box-shadow: 0 0 12px rgba(185, 135, 91, 0.38);
`;

/* =========================
   Motion control
========================= */

const MotionToggle = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;

  gap: 8px;

  min-height: 38px;

  padding: 8px 12px;

  border-radius: 10px;

  border: 1px solid rgba(214, 182, 159, 0.18);

  background: rgba(47, 27, 18, 0.53);

  color: ${({ theme }) => theme.colors.champagne};

  font-size: 0.72rem;
  font-weight: 650;

  cursor: pointer;

  transition:
    background 250ms ease,
    border-color 250ms ease;

  span {
    font-size: 0.9rem;
  }

  &:hover {
    background: rgba(90, 56, 37, 0.85);

    border-color: rgba(214, 182, 159, 0.5);
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

/* =========================
   Hero typography
========================= */

const HeroCopy = styled.div`
  max-width: 840px;

  min-width: 0;

  display: grid;
  gap: 20px;
`;

const Title = styled.h1`
  margin: 0;

  min-width: 0;

  font-size: clamp(2.65rem, 6.6vw, 5.7rem);

  line-height: 1.04;

  font-weight: 900;

  letter-spacing: -0.055em;

  overflow-wrap: break-word;

  @media (max-width: 420px) {
    font-size: clamp(2.35rem, 10vw, 3rem);
  }
`;

const TitleBase = styled.span`
  display: block;

  color: ${({ theme }) => theme.colors.ivory};

  text-shadow:
    0 2px 0 rgba(28, 16, 11, 0.55),
    0 10px 32px rgba(28, 16, 11, 0.4);
`;

const GradientWord = styled.span`
  display: block;

  padding-bottom: 0.08em;

  color: ${({ theme }) => theme.colors.champagne};

  @supports ((-webkit-background-clip: text) or (background-clip: text)) {
    background: linear-gradient(
      105deg,
      #fff9f2 0%,
      #ead0b5 26%,
      #d6b69f 60%,
      #b9875b 100%
    );

    -webkit-background-clip: text;
    background-clip: text;

    -webkit-text-fill-color: transparent;
    color: transparent;

    filter: drop-shadow(0 5px 12px rgba(28, 16, 11, 0.24));
  }
`;

const WordStage = styled.span`
  display: grid;

  min-width: 0;

  margin-top: 5px;

  overflow: hidden;
`;

const SizingWord = styled.span`
  grid-area: 1 / 1;

  min-width: 0;

  display: block;

  padding-bottom: 0.08em;

  visibility: hidden;

  pointer-events: none;
`;

const AnimatedWord = styled(motion.span)`
  grid-area: 1 / 1;

  min-width: 0;

  display: block;

  align-self: start;
`;

const Subtitle = styled.p`
  max-width: 650px;

  margin: 0;

  color: ${({ theme }) => theme.colors.cream};

  font-size: clamp(1rem, 1.5vw, 1.18rem);

  font-weight: 400;

  line-height: 1.8;

  text-shadow: 0 2px 14px rgba(28, 16, 11, 0.35);
`;

const ScreenReaderText = styled.span`
  position: absolute;

  width: 1px;
  height: 1px;

  padding: 0;
  margin: -1px;

  overflow: hidden;

  clip: rect(0, 0, 0, 0);

  white-space: nowrap;

  border: 0;
`;

/* =========================
   Training level cards
========================= */

const LevelGrid = styled.ul`
  display: grid;

  grid-template-columns: repeat(4, minmax(0, 1fr));

  gap: 12px;

  max-width: 1040px;

  padding: 0;
  margin: 8px 0 0;

  list-style: none;

  @media (max-width: 900px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 420px) {
    gap: 8px;
  }
`;

const LevelCard = styled.li`
  position: relative;

  min-width: 0;

  padding: 19px 17px;

  border-radius: ${({ theme }) => theme.radius.md};

  overflow: hidden;

  background: ${({ theme }) =>
    theme.mode === "light"
      ? theme.gradients.lightSurface
      : `
        linear-gradient(
          145deg,
          rgba(74, 45, 32, 0.95),
          rgba(47, 27, 18, 0.96)
        )
      `};

  border: 1px solid
    ${({ theme }) =>
      theme.mode === "light"
        ? "rgba(185,135,91,0.24)"
        : "rgba(214,182,159,0.12)"};

  box-shadow:
    0 10px 24px rgba(28, 16, 11, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);

  transition:
    transform 250ms ease,
    box-shadow 250ms ease;

  &::before {
    content: "";

    position: absolute;

    top: 0;
    left: 17px;

    width: 35px;
    height: 2px;

    background: ${({ theme }) => theme.colors.bronze};

    border-radius: 0 0 3px 3px;
  }

  @media (hover: hover) {
    &:hover {
      transform: translateY(-4px);

      box-shadow:
        0 18px 34px rgba(28, 16, 11, 0.27),
        0 0 18px rgba(185, 135, 91, 0.08);
    }
  }

  @media (max-width: 420px) {
    padding: 14px 11px;

    border-radius: 12px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;

    &:hover {
      transform: none;
    }
  }
`;

const LevelTitle = styled.strong`
  display: block;

  margin-bottom: 7px;

  color: ${({ theme }) => theme.colors.textPrimary};

  font-size: clamp(0.88rem, 1.3vw, 1.06rem);

  font-weight: 800;

  line-height: 1.3;

  overflow-wrap: break-word;
`;

const LevelDescription = styled.span`
  display: block;

  color: ${({ theme }) => theme.colors.textSecondary};

  font-size: 0.79rem;

  line-height: 1.6;

  @media (max-width: 420px) {
    font-size: 0.72rem;
  }
`;

/* =========================
   CTA layout
========================= */

const CTAWrap = styled.div`
  display: grid;

  grid-template-columns: repeat(4, minmax(0, 1fr));

  gap: 11px;

  margin-top: 2px;

  @media (max-width: 1020px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 520px) {
    grid-template-columns: 1fr;

    gap: 12px;
  }
`;

const CTALabel = styled.span`
  min-width: 0;

  line-height: 1.45;

  overflow-wrap: break-word;
`;

const CTAArrow = styled.span`
  flex-shrink: 0;

  font-size: 1.25rem;

  line-height: 1;

  transition: transform 250ms ease;
`;

/* =========================
   Premium button variants
========================= */

const CTA = styled(Link)`
  position: relative;

  display: flex;
  align-items: center;
  justify-content: space-between;

  min-width: 0;
  min-height: 58px;

  gap: 12px;

  padding: 15px 16px;

  overflow: hidden;

  border-radius: 13px;

  border: 1px solid rgba(214, 182, 159, 0.18);

  font-size: clamp(0.74rem, 1vw, 0.81rem);

  font-weight: 800;

  letter-spacing: 0.025em;

  text-decoration: none;

  -webkit-tap-highlight-color: transparent;

  transition:
    transform 250ms ease,
    box-shadow 250ms ease,
    background 250ms ease,
    border-color 250ms ease;

  /* Primary champagne button */

  ${({ theme, $variant }) =>
    $variant === "primary" &&
    css`
      color: ${theme.colors.espresso};

      background: ${theme.gradients.bronze};

      border-color: rgba(234, 208, 181, 0.6);

      box-shadow:
        0 10px 25px rgba(185, 135, 91, 0.22),
        0 3px 0 #92613c,
        inset 0 1px 0 rgba(255, 255, 255, 0.6);

      &:hover {
        background: linear-gradient(135deg, #fff9f2, #ead0b5, #c49a76);
      }
    `}

  /* Secondary rich brown button */

  ${({ theme, $variant }) =>
    $variant === "secondary" &&
    css`
      color: ${theme.colors.ivory};

      background: linear-gradient(145deg, #694630, #4a2d20);

      border-color: rgba(185, 135, 91, 0.38);

      box-shadow:
        0 9px 22px rgba(28, 16, 11, 0.23),
        inset 0 1px 0 rgba(255, 255, 255, 0.08);

      &:hover {
        background: #704a32;

        border-color: ${theme.colors.bronze};
      }
    `}

  /* Warm ivory button */

  ${({ theme, $variant }) =>
    $variant === "tertiary" &&
    css`
      color: ${theme.colors.darkBrown};

      background: linear-gradient(145deg, #fff9f2, #e5cbb5);

      box-shadow: 0 8px 20px rgba(28, 16, 11, 0.16);

      &:hover {
        background: ${theme.colors.ivory};
      }
    `}

  /* Curriculum outline button */

  ${({ theme, $variant }) =>
    $variant === "outline" &&
    css`
      color: ${theme.colors.champagne};

      background: rgba(47, 27, 18, 0.48);

      border-color: rgba(214, 182, 159, 0.34);

      box-shadow: 0 8px 18px rgba(28, 16, 11, 0.12);

      &:hover {
        background: rgba(90, 56, 37, 0.75);

        border-color: ${theme.colors.bronze};
      }
    `}

  @media (hover: hover) {
    &:hover {
      transform: translateY(-3px);

      ${CTAArrow} {
        transform: translateX(3px);
      }
    }
  }

  &:active {
    transform: translateY(1px);
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.champagne};

    outline-offset: 4px;
  }

  @media (max-width: 520px) {
    min-height: 55px;

    padding: 15px 18px;

    font-size: 0.83rem;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;

    &:hover,
    &:active {
      transform: none;
    }

    ${CTAArrow} {
      transition: none;
    }

    &:hover ${CTAArrow} {
      transform: none;
    }
  }
`;
