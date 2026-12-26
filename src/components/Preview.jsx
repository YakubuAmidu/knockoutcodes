// src/components/Preview.jsx

import React, { useEffect, useId, useMemo, useState } from "react";

import styled, { css } from "styled-components";

import { Link } from "react-router-dom";

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

/* =========================
   Default preview data
========================= */

const defaultData = {
  hero: {
    kicker: "KNOCKOUTCODES • ELITE BOXING SYSTEM",

    hookPhrases: [
      "MOST PEOPLE PUNCH. FEW KNOW HOW TO FIGHT.",
      "TRAIN CLEAN. HIT SHARP. MOVE DANGEROUS.",
      "STOP WASTING ROUNDS. BUILD REAL SKILL.",
    ],

    subtitle:
      "A premium boxing system built for power, defense, footwork, conditioning, and fight IQ — from beginner to complete fight camp.",
  },

  skills: [
    "Stance",
    "Jab",
    "Cross",
    "Hook",
    "Uppercut",
    "Footwork",
    "Head Movement",
    "Defense",
    "Counters",
    "Combos",
    "Conditioning",
    "Bag Work",
    "Shadowboxing",
    "Ring IQ",
  ],

  cards: [
    {
      id: "fight-camp",
      eyebrow: "START HERE",
      title: "Fight Camp System",
      description:
        "Enter the full KnockoutCodes roadmap: beginner, intermediate, advanced, and complete fight-camp structure.",
      cta: "Start Fight Camp",
      to: "/fight-camp",
      featured: true,
    },
    {
      id: "courses",
      eyebrow: "TRAIN STEP BY STEP",
      title: "Elite Online Courses",
      description:
        "Learn stance, power shots, defense, combinations, conditioning, and boxing IQ with a clear progression system.",
      cta: "Explore Courses",
      to: "/courses",
    },
    {
      id: "coaching",
      eyebrow: "PERSONAL CORRECTION",
      title: "1-on-1 Coaching",
      description:
        "Get personal boxing guidance to fix your form, sharpen speed, build confidence, and stop repeating bad habits.",
      cta: "Book Coaching",
      to: "/coachings",
    },
    {
      id: "ebook",
      eyebrow: "TRAIN ANYWHERE",
      title: "Premium Boxing E-Book",
      description:
        "Grab the boxing playbook with drills, routines, fundamentals, mindset, and fight principles you can follow anywhere.",
      cta: "Grab The E-Book",
      to: "/ebooks",
    },
  ],
};

/* =========================
   Main preview component
========================= */

export default function Preview({ data = defaultData }) {
  const headingId = useId();

  const prefersReducedMotion = useReducedMotion();

  const [index, setIndex] = useState(0);

  const [motionPreference, setMotionPreference] = useState(null);

  const motionEnabled = motionPreference ?? !prefersReducedMotion;

  const hero = data?.hero || defaultData.hero;

  const skills = (
    Array.isArray(data?.skills) ? data.skills : defaultData.skills
  ).filter((skill) => typeof skill === "string" && skill.trim().length > 0);

  const cards = (
    Array.isArray(data?.cards) ? data.cards : defaultData.cards
  ).filter((card) => card && typeof card === "object");

  const hookPhrases = useMemo(() => {
    if (!Array.isArray(hero?.hookPhrases)) {
      return defaultData.hero.hookPhrases;
    }

    const phrases = hero.hookPhrases.filter(
      (phrase) => typeof phrase === "string" && phrase.trim().length > 0,
    );

    return phrases.length ? phrases : defaultData.hero.hookPhrases;
  }, [hero?.hookPhrases]);

  const activeIndex = index % hookPhrases.length;

  /* =========================
     Rotating headline
  ========================= */

  useEffect(() => {
    if (!motionEnabled || hookPhrases.length < 2) {
      return;
    }

    const timer = window.setInterval(() => {
      setIndex((previous) => (previous + 1) % hookPhrases.length);
    }, 3000);

    return () => window.clearInterval(timer);
  }, [motionEnabled, hookPhrases.length]);

  const toggleMotion = () => {
    setMotionPreference(!motionEnabled);
  };

  return (
    <Section aria-labelledby={headingId}>
      <AmbientLight aria-hidden="true" />

      <Wrap>
        {/* Preview introduction */}

        <Intro>
          <IntroContent>
            <IntroTop>
              <Kicker>
                <KickerLine aria-hidden="true" />

                {hero.kicker || defaultData.hero.kicker}
              </Kicker>

              {hookPhrases.length > 1 && (
                <MotionToggle type="button" onClick={toggleMotion}>
                  <span aria-hidden="true">{motionEnabled ? "Ⅱ" : "▶"}</span>

                  {motionEnabled ? "Pause text" : "Play text"}
                </MotionToggle>
              )}
            </IntroTop>

            <Headline id={headingId}>
              <ScreenReaderText>{hookPhrases.join(" ")}</ScreenReaderText>

              <HeadlineStage aria-hidden="true">
                {hookPhrases.map((phrase, i) => (
                  <SizingHeadline key={`${phrase}-${i}`}>
                    {phrase}
                  </SizingHeadline>
                ))}

                <AnimatePresence mode="wait" initial={false}>
                  <AnimatedHeadline
                    key={`${activeIndex}-${hookPhrases[activeIndex]}`}
                    initial={motionEnabled ? { opacity: 0, y: 16 } : false}
                    animate={{
                      opacity: 1,
                      y: 0,
                    }}
                    exit={
                      motionEnabled ? { opacity: 0, y: -16 } : { opacity: 1 }
                    }
                    transition={{
                      duration: motionEnabled ? 0.35 : 0,

                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <GradientHeadline>
                      {hookPhrases[activeIndex]}
                    </GradientHeadline>
                  </AnimatedHeadline>
                </AnimatePresence>
              </HeadlineStage>
            </Headline>

            <Subtitle>{hero.subtitle || defaultData.hero.subtitle}</Subtitle>
          </IntroContent>

          {/* Main action buttons */}

          <HeroActions>
            <HeroButton to="/fight-camp" $primary>
              <span>START YOUR FIGHT CAMP</span>

              <Arrow aria-hidden="true">→</Arrow>
            </HeroButton>

            <HeroButton to="/curriculum">
              <span>SEE FULL CURRICULUM</span>

              <Arrow aria-hidden="true">→</Arrow>
            </HeroButton>
          </HeroActions>
        </Intro>

        {/* Offer cards */}

        <Cards aria-label="KnockoutCodes training programs">
          {cards.map((card, i) => (
            <Card
              key={`${card.id || card.to || card.title}-${i}`}
              to={card.to || "/"}
              $featured={Boolean(card.featured)}
            >
              <CardEyebrow $featured={Boolean(card.featured)}>
                {card.eyebrow || "ELITE SYSTEM"}
              </CardEyebrow>

              <CardTitle>{card.title}</CardTitle>

              <CardDesc $featured={Boolean(card.featured)}>
                {card.description}
              </CardDesc>

              <CardCta $featured={Boolean(card.featured)}>
                <span>{card.cta}</span>

                <Arrow aria-hidden="true">→</Arrow>
              </CardCta>
            </Card>
          ))}
        </Cards>

        {/* Training skills */}

        <SkillsPanel>
          <SkillsHeading>
            <SkillsTitle>Core Boxing Skills</SkillsTitle>

            <SkillsProgress>Beginner → Complete Fight Camp</SkillsProgress>
          </SkillsHeading>

          <SkillsList aria-label="Boxing skills">
            {skills.map((skill, i) => (
              <Chip key={`${skill}-${i}`}>{skill}</Chip>
            ))}
          </SkillsList>
        </SkillsPanel>
      </Wrap>
    </Section>
  );
}

/* =========================
   Shared styling
========================= */

const interactive = css`
  -webkit-tap-highlight-color: transparent;

  transition:
    transform 250ms ease,
    background 250ms ease,
    box-shadow 250ms ease,
    border-color 250ms ease;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.champagne};

    outline-offset: 4px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;

    &:hover,
    &:active {
      transform: none;
    }
  }
`;

/* =========================
   Main section background
========================= */

const Section = styled.section`
  position: relative;

  isolation: isolate;

  overflow: hidden;

  width: 100%;

  padding-block: clamp(52px, 7vw, 96px);

  background: linear-gradient(180deg, #2f1b12 0%, #3d261a 52%, #2f1b12 100%);

  color: ${({ theme }) => theme.colors.ivory};
`;

const AmbientLight = styled.div`
  position: absolute;
  inset: 0;

  z-index: -1;

  pointer-events: none;

  background:
    radial-gradient(
      ellipse at 90% 5%,
      rgba(185, 135, 91, 0.12),
      transparent 40%
    ),
    radial-gradient(
      ellipse at 0% 90%,
      rgba(214, 182, 159, 0.08),
      transparent 42%
    );
`;

const Wrap = styled.div`
  position: relative;

  width: 100%;

  max-width: ${({ theme }) => theme.layout.max};

  margin: 0 auto;

  padding-inline: clamp(16px, 3vw, 28px);

  display: grid;

  gap: clamp(26px, 4vw, 42px);
`;

/* =========================
   Preview introduction
========================= */

const Intro = styled.div`
  display: grid;

  grid-template-columns:
    minmax(0, 1fr)
    minmax(220px, 0.36fr);

  align-items: end;

  gap: 34px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;

    gap: 22px;
  }
`;

const IntroContent = styled.div`
  display: grid;

  gap: 17px;

  min-width: 0;
`;

const IntroTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;

  flex-wrap: wrap;

  gap: 12px;
`;

const Kicker = styled.div`
  display: inline-flex;
  align-items: center;

  gap: 9px;

  color: ${({ theme }) => theme.colors.champagne};

  font-size: 0.68rem;

  font-weight: 750;

  letter-spacing: 0.13em;
  text-transform: uppercase;

  line-height: 1.6;
`;

const KickerLine = styled.span`
  width: 23px;
  height: 2px;

  flex-shrink: 0;

  background: ${({ theme }) => theme.gradients.bronze};

  border-radius: 999px;

  box-shadow: 0 0 12px rgba(185, 135, 91, 0.22);
`;

/* =========================
   Motion control
========================= */

const MotionToggle = styled.button`
  display: inline-flex;
  align-items: center;

  gap: 7px;

  min-height: 34px;

  padding: 6px 10px;

  border-radius: 9px;

  border: 1px solid rgba(214, 182, 159, 0.15);

  background: rgba(28, 16, 11, 0.14);

  color: ${({ theme }) => theme.colors.lightBrown};

  font-size: 0.71rem;

  font-weight: 650;

  cursor: pointer;

  ${interactive}

  &:hover {
    background: rgba(214, 182, 159, 0.09);

    border-color: rgba(214, 182, 159, 0.35);
  }
`;

/* =========================
   Premium headline
========================= */

const Headline = styled.h2`
  margin: 0;

  min-width: 0;

  font-size: clamp(2rem, 4.65vw, 3.85rem);

  font-weight: 900;

  line-height: 1.08;

  letter-spacing: -0.045em;

  overflow-wrap: break-word;

  @media (max-width: 420px) {
    font-size: clamp(1.85rem, 8vw, 2.45rem);
  }
`;

const HeadlineStage = styled.span`
  display: grid;

  min-width: 0;

  overflow: hidden;
`;

const SizingHeadline = styled.span`
  display: block;

  grid-area: 1 / 1;

  min-width: 0;

  padding-bottom: 0.08em;

  visibility: hidden;

  pointer-events: none;
`;

const AnimatedHeadline = styled(motion.span)`
  display: block;

  grid-area: 1 / 1;

  align-self: start;

  min-width: 0;
`;

const GradientHeadline = styled.span`
  display: block;

  padding-bottom: 0.08em;

  color: ${({ theme }) => theme.colors.champagne};

  @supports ((-webkit-background-clip: text) or (background-clip: text)) {
    background: linear-gradient(110deg, #fff9f2 0%, #ead0b5 45%, #b9875b 100%);

    -webkit-background-clip: text;
    background-clip: text;

    -webkit-text-fill-color: transparent;
    color: transparent;

    filter: drop-shadow(0 5px 12px rgba(28, 16, 11, 0.23));
  }
`;

const Subtitle = styled.p`
  max-width: 730px;

  margin: 0;

  color: ${({ theme }) => theme.colors.cream};

  font-size: clamp(0.98rem, 1.4vw, 1.11rem);

  line-height: 1.8;

  font-weight: 400;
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
   Hero action buttons
========================= */

const HeroActions = styled.div`
  display: grid;

  gap: 12px;

  @media (max-width: 900px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
  }
`;

const Arrow = styled.span`
  flex-shrink: 0;

  font-size: 1.15rem;

  line-height: 1;

  transition: transform 250ms ease;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const HeroButton = styled(Link)`
  display: flex;
  align-items: center;
  justify-content: space-between;

  gap: 12px;

  min-height: 55px;

  min-width: 0;

  padding: 14px 16px;

  border-radius: 13px;

  text-decoration: none;

  font-size: 0.78rem;

  line-height: 1.45;

  letter-spacing: 0.025em;

  font-weight: 800;

  ${interactive}

  ${({ theme, $primary }) =>
    $primary
      ? css`
          color: ${theme.colors.espresso};

          background: ${theme.gradients.bronze};

          border: 1px solid rgba(234, 208, 181, 0.5);

          box-shadow:
            0 9px 24px rgba(185, 135, 91, 0.17),
            0 3px 0 #92613c,
            inset 0 1px 0 rgba(255, 255, 255, 0.5);

          &:hover {
            background: ${theme.colors.champagne};
          }
        `
      : css`
          color: ${theme.colors.champagne};

          background: rgba(28, 16, 11, 0.18);

          border: 1px solid rgba(214, 182, 159, 0.25);

          &:hover {
            background: ${theme.colors.brown};

            border-color: ${theme.colors.bronze};
          }
        `}

  @media (hover: hover) {
    &:hover {
      transform: translateY(-2px);

      ${Arrow} {
        transform: translateX(3px);
      }
    }
  }

  &:active {
    transform: translateY(1px);
  }

  @media (prefers-reduced-motion: reduce) {
    &:hover,
    &:active {
      transform: none;
    }

    &:hover ${Arrow} {
      transform: none;
    }
  }
`;

/* =========================
   Offer card grid
========================= */

const Cards = styled.div`
  display: grid;

  grid-template-columns: repeat(4, minmax(0, 1fr));

  gap: 14px;

  @media (max-width: 1000px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`;

/* =========================
   Luxury offer card
========================= */

const Card = styled(Link)`
  position: relative;

  isolation: isolate;

  overflow: hidden;

  display: flex;
  flex-direction: column;

  min-width: 0;
  min-height: 285px;

  padding: clamp(19px, 2vw, 24px);

  border-radius: ${({ theme }) => theme.radius.lg};

  text-decoration: none;

  ${interactive}

  ${({ theme, $featured }) =>
    $featured
      ? css`
          color: ${theme.colors.espresso};

          background: linear-gradient(
            145deg,
            #fff9f2 0%,
            #ead0b5 38%,
            #d6b69f 72%,
            #b9875b 100%
          );

          border: 1px solid rgba(234, 208, 181, 0.5);

          box-shadow:
            0 18px 36px rgba(28, 16, 11, 0.22),
            inset 0 1px 0 rgba(255, 255, 255, 0.7);
        `
      : css`
          color: ${theme.colors.textPrimary};

          background: ${theme.gradients.surface};

          border: 1px solid ${theme.colors.border};

          box-shadow: ${theme.shadow.premium};
        `}

  &::before {
    content: "";

    position: absolute;

    top: 0;
    left: 24px;

    width: 48px;
    height: 3px;

    background: ${({ theme, $featured }) =>
      $featured ? theme.colors.brown : theme.colors.bronze};

    border-radius: 0 0 4px 4px;

    pointer-events: none;
  }

  &::after {
    content: "";

    position: absolute;
    inset: 0;

    z-index: -1;

    pointer-events: none;

    background: radial-gradient(
      ellipse at top right,
      rgba(255, 255, 255, 0.1),
      transparent 50%
    );

    opacity: 0.45;

    transition: opacity 250ms ease;
  }

  @media (hover: hover) {
    &:hover {
      transform: translateY(-5px);

      border-color: ${({ theme }) => theme.colors.bronze};

      box-shadow:
        0 24px 44px rgba(28, 16, 11, 0.3),
        0 0 18px rgba(185, 135, 91, 0.1);

      &::after {
        opacity: 1;
      }

      ${Arrow} {
        transform: translateX(4px);
      }
    }
  }

  @media (max-width: 560px) {
    min-height: 235px;

    padding: 22px;
  }

  @media (prefers-reduced-motion: reduce) {
    &:hover,
    &:active {
      transform: none;
    }

    &::after {
      transition: none;
    }

    &:hover ${Arrow} {
      transform: none;
    }
  }
`;

const CardEyebrow = styled.div`
  margin-bottom: 14px;

  color: ${({ theme, $featured }) =>
    $featured ? theme.colors.brown : theme.colors.accent};

  font-size: 0.65rem;

  font-weight: 800;

  letter-spacing: 0.12em;
  text-transform: uppercase;

  line-height: 1.45;
`;

const CardTitle = styled.h3`
  margin: 0 0 13px;

  font-size: clamp(1.25rem, 1.8vw, 1.6rem);

  font-weight: 850;

  line-height: 1.18;

  letter-spacing: -0.035em;

  overflow-wrap: break-word;
`;

const CardDesc = styled.p`
  margin: 0 0 22px;

  color: ${({ theme, $featured }) =>
    $featured ? theme.colors.darkBrown : theme.colors.textSecondary};

  font-size: 0.87rem;

  line-height: 1.75;
`;

const CardCta = styled.span`
  display: flex;
  align-items: center;
  justify-content: space-between;

  gap: 10px;

  width: 100%;

  min-height: 46px;

  margin-top: auto;

  padding: 12px 13px;

  border-radius: 11px;

  font-size: 0.79rem;

  font-weight: 800;

  line-height: 1.45;

  ${({ theme, $featured }) =>
    $featured
      ? css`
          background: linear-gradient(145deg, #3d261a, #2f1b12);

          color: ${theme.colors.ivory};

          box-shadow: 0 5px 12px rgba(28, 16, 11, 0.16);
        `
      : css`
          background: ${theme.colors.surfaceGlass};

          color: ${theme.colors.accent};

          border: 1px solid ${theme.colors.border};
        `}
`;

/* =========================
   Core skills panel
========================= */

const SkillsPanel = styled.div`
  display: grid;

  grid-template-columns:
    minmax(185px, 0.34fr)
    minmax(0, 1fr);

  align-items: center;

  gap: 24px;

  padding: clamp(20px, 3vw, 30px);

  border-radius: ${({ theme }) => theme.radius.xl};

  background: ${({ theme }) => theme.gradients.surface};

  color: ${({ theme }) => theme.colors.textPrimary};

  border: 1px solid ${({ theme }) => theme.colors.border};

  box-shadow: ${({ theme }) => theme.shadow.premium};

  @media (max-width: 760px) {
    grid-template-columns: 1fr;

    gap: 18px;
  }
`;

const SkillsHeading = styled.div`
  display: grid;

  gap: 8px;

  min-width: 0;
`;

const SkillsTitle = styled.h3`
  margin: 0;

  color: ${({ theme }) => theme.colors.textPrimary};

  font-size: clamp(1.2rem, 2vw, 1.55rem);

  font-weight: 850;

  letter-spacing: -0.035em;
`;

const SkillsProgress = styled.span`
  color: ${({ theme }) => theme.colors.textSecondary};

  font-size: 0.76rem;

  font-weight: 650;

  line-height: 1.55;
`;

const SkillsList = styled.ul`
  display: flex;
  flex-wrap: wrap;

  gap: 9px;

  padding: 0;
  margin: 0;

  list-style: none;
`;

const Chip = styled.li`
  padding: 8px 12px;

  border-radius: 999px;

  background: ${({ theme }) =>
    theme.mode === "light" ? theme.colors.cream : theme.colors.walnut};

  color: ${({ theme }) =>
    theme.mode === "light" ? theme.colors.brown : theme.colors.champagne};

  border: 1px solid ${({ theme }) => theme.colors.border};

  font-size: 0.76rem;

  font-weight: 650;

  line-height: 1.5;

  @media (max-width: 420px) {
    padding: 7px 10px;

    font-size: 0.72rem;
  }
`;
