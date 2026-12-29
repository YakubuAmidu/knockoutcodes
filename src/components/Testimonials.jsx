import { useCallback, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation } from "react-router-dom";
import styled, { css, keyframes } from "styled-components";
import { ChevronLeft, ChevronRight, Pause, Play, Quote, RefreshCw } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { apiBase, mediaOrigin } from "../../utils/apiBase.js";
import { fetchTestimonials } from "../reducers/testimonial/testimonialActions";
import TestimonialForm from "./TestimonialForm";
import { useTestimonialLiveUpdates } from "../hooks/useTestimonialLiveUpdates.js";

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2)
    .map((word) => Array.from(word)[0]).join("").toUpperCase() || "KC";
}

function Avatar({ name, imageUrl }) {
  const [failed, setFailed] = useState(false);
  const src = imageUrl.startsWith("/api/v1/testimonials/")
    ? `${apiBase.replace(/\/$/, "")}${imageUrl.slice("/api/v1".length)}`
    : imageUrl.startsWith("/") ? `${mediaOrigin}${imageUrl}` : imageUrl;
  return (
    <AvatarWell>
      <span aria-hidden="true">{initials(name)}</span>
      {src && !failed && <img src={src} alt="" loading="lazy" decoding="async"
        referrerPolicy="no-referrer" onError={() => setFailed(true)} />}
    </AvatarWell>
  );
}

function TestimonialCard({ item }) {
  const date = item.createdAt ? new Date(item.createdAt) : null;
  const dateLabel = date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "";
  return (
    <ReviewCard>
      <ReviewTop>
        <Avatar key={item.imageUrl} name={item.name} imageUrl={item.imageUrl} />
        <Reviewer>
          <h3>{item.name}</h3>
          {dateLabel && <time dateTime={date.toISOString()}>{dateLabel}</time>}
        </Reviewer>
        <Quote size={24} aria-hidden="true" />
      </ReviewTop>
      <Rating aria-label={`Rated ${item.rating} out of 5 stars`}>
        <span aria-hidden="true">{"★".repeat(item.rating)}<i>{"★".repeat(5 - item.rating)}</i></span>
        <strong aria-hidden="true">{item.rating.toFixed(1)} / 5</strong>
      </Rating>
      <ReviewText>“{item.message}”</ReviewText>
      <ReviewFooter>Admin-approved testimonial</ReviewFooter>
    </ReviewCard>
  );
}

function TestimonialRail({ items }) {
  // Four identical groups keep the viewport filled even with only two reviews.
  // Duplicates are only visual; assistive technology receives one set of reviews.
  return (
    <Marquee aria-label="Scrolling community testimonials">
      <MarqueeTrack $duration={items.length * 12}>
        {[0, 1, 2, 3].map((group) => (
          <MarqueeGroup key={group} aria-hidden={group > 0 ? true : undefined}>
            {items.map((item) => <TestimonialCard key={item.id} item={item} />)}
          </MarqueeGroup>
        ))}
      </MarqueeTrack>
    </Marquee>
  );
}

export default function Testimonials() {
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const { user, initializing, isAuthenticated } = useAuth();
  const { testimonials, loading, refreshError, error, total, pages, page: loadedPage } =
    useSelector((state) => state.testimonials);
  const [page, setPage] = useState(1);
  const [autoScroll, setAutoScroll] = useState(true);

  const loadTestimonials = useCallback((signal) => dispatch(fetchTestimonials(page, signal)), [dispatch, page]);
  const { refresh: refreshTestimonials, refreshInBackground, manualRefreshing } = useTestimonialLiveUpdates(loadTestimonials);

  useEffect(() => {
    if (!loading && !error && loadedPage === page && page > pages) setPage(pages);
  }, [loading, error, loadedPage, page, pages]);

  const ready = !loading && !error && page === loadedPage && page <= pages;
  const isAdmin = ["admin", "owner", "superadmin"].includes(user?.role);

  return (
    <Section aria-labelledby="kc-testimonials-heading">
      <Wrap>
        <Hero>
          <div>
            <Eyebrow>THE KNOCKOUTCODES COMMUNITY</Eyebrow>
            <h2 id="kc-testimonials-heading">Proof hits harder <span>when real people say it.</span></h2>
            <p>Explore the experiences shared by our community, from training and technique to courses and personal progress.</p>
            <HeroLink href="#kc-testimonial-submission">Share your experience <span aria-hidden="true">↗</span></HeroLink>
          </div>
          {ready && <Summary>
            <span>Published testimonials</span>
            <strong>{total.toLocaleString("en-US")}</strong>
            <p>Reviewed by our team before publication.</p>
          </Summary>}
        </Hero>

        <ReviewSection aria-labelledby="kc-reviews-heading" aria-busy={loading}>
          <SectionBar>
            <div>
              <h2 id="kc-reviews-heading">Community testimonials</h2>
              {ready && total > 0 && <p>Showing page {page} of {pages}</p>}
              {refreshError && <p role="status">{refreshError}</p>}
            </div>
            <ReviewControls>
              {ready && testimonials.length > 1 && (
                <MotionButton type="button" onClick={() => setAutoScroll((enabled) => !enabled)}
                  aria-label={autoScroll ? "Pause automatic testimonial scrolling and read all" : "Resume automatic testimonial scrolling"}>
                  {autoScroll ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
                  {autoScroll ? "Pause scroll" : "Resume scroll"}
                </MotionButton>
              )}
              <Refresh type="button" disabled={manualRefreshing} aria-busy={manualRefreshing}
                onClick={refreshTestimonials} aria-label="Refresh testimonials">
                <RefreshIcon>
                  {manualRefreshing ? <Spinner $compact aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}
                </RefreshIcon>
                {manualRefreshing ? "Refreshing" : "Refresh"}
              </Refresh>
            </ReviewControls>
          </SectionBar>
          {loading || (!ready && !error) ? (
            <Status role="status"><Spinner /> Loading testimonials…</Status>
          ) : error ? (
            <Status role="alert">
              <p>{error}</p>
              <SmallButton type="button" disabled={manualRefreshing} onClick={refreshTestimonials}>Try again</SmallButton>
              {page > 1 && <SmallButton type="button" onClick={() => setPage(1)}>First page</SmallButton>}
            </Status>
          ) : testimonials.length === 0 ? (
            <Status role="status">
              <Quote size={28} aria-hidden="true" />
              <h3>{total === 0 ? "Be the first to share your experience." : "No testimonials available on this page."}</h3>
              <p>{total === 0 ? "Approved testimonials will appear here." : "Try another page or refresh."}</p>
            </Status>
          ) : autoScroll && testimonials.length > 1 ? (
            <TestimonialRail items={testimonials} />
          ) : (
            <ReviewGrid>
              {testimonials.map((item) => <TestimonialCard key={item.id} item={item} />)}
            </ReviewGrid>
          )}
          {ready && pages > 1 && <Pagination aria-label="Testimonial pages">
            <SmallButton disabled={page <= 1} type="button" onClick={() => setPage((n) => n - 1)}>
              <ChevronLeft size={18} aria-hidden="true" /> Previous
            </SmallButton>
            <span>Page {page} of {pages}</span>
            <SmallButton disabled={page >= pages} type="button" onClick={() => setPage((n) => n + 1)}>
              Next <ChevronRight size={18} aria-hidden="true" />
            </SmallButton>
          </Pagination>}
        </ReviewSection>

        <Submission id="kc-testimonial-submission">
          {initializing ? <Status role="status"><Spinner /> Checking your account…</Status>
            : isAuthenticated && !isAdmin ? (
              <TestimonialForm key={String(user?._id || user?.id || "member")}
                onSubmitted={refreshInBackground} />
            ) : (
              <LoginPanel>
                <Eyebrow>SHARE YOUR EXPERIENCE</Eyebrow>
                <h2>{isAdmin ? "Testimonial moderation" : "Your story matters."}</h2>
                <p>{isAdmin ? "Use the administrator testimonial manager to review, approve or edit customer submissions." : "Sign in to submit your testimonial. Your submission will be reviewed before it is published."}</p>
                <PrimaryLink to={isAdmin ? "/admin/testimonials" : "/login"}
                  state={isAdmin ? undefined : { from: pathname }}>
                  {isAdmin ? "Manage testimonials" : "Sign in to share"}
                </PrimaryLink>
              </LoginPanel>
            )}
        </Submission>
      </Wrap>
    </Section>
  );
}

const spin = keyframes`to { transform: rotate(360deg); }`;
const Section = styled.section`
  padding: clamp(3.25rem, 7vw, 6.5rem) clamp(1rem, 4vw, 2.5rem);
  background: var(--kc-page);
  color: var(--kc-text);
  isolation: isolate;
  overflow-wrap: anywhere;
`;
const Wrap = styled.div`
  max-width: 1200px;
  margin: 0 auto;
`;
const Hero = styled.header`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(190px, 260px);
  align-items: end;
  gap: clamp(1.5rem, 5vw, 4rem);
  padding-bottom: clamp(2rem, 5vw, 4rem);
  border-bottom: 1px solid var(--kc-line);
  h2 {
    margin: .85rem 0 1rem;
    max-width: 800px;
    color: var(--kc-text);
    font-size: clamp(2.45rem, 5.7vw, 5rem);
    line-height: 1.02;
    font-weight: 850;
    letter-spacing: -.055em;
    span { display: block; color: var(--kc-accent); }
  }
  p { color: var(--kc-muted); max-width: 640px; line-height: 1.7; margin: 0; font-size: 1.04rem; }
  @media(max-width: 720px) { grid-template-columns: minmax(0, 1fr); }
`;
const Eyebrow = styled.span`
  display: block; color: var(--kc-accent); font-weight: 800;
  letter-spacing: .13em; font-size: .72rem;
`;
const HeroLink = styled.a`
  display: inline-flex; align-items: center; gap: .65rem;
  margin-top: 1.4rem; padding: .8rem 0; color: var(--kc-accent);
  font-weight: 800; border-bottom: 1px solid currentColor;
  &:hover { color: var(--kc-text); }
`;
const Summary = styled.div`
  padding: 1.6rem; background: var(--kc-panel-gradient); border-radius: 24px;
  box-shadow: var(--kc-shadow); border: 1px solid var(--kc-line);
  span { color: var(--kc-muted); font-weight: 650; font-size: .86rem; }
  strong { display: block; font-size: clamp(2.6rem, 4.1vw, 4.3rem); line-height: 1.2; font-weight: 850; color: var(--kc-accent); font-variant-numeric: tabular-nums; }
  p { font-size: .85rem; line-height: 1.45; }
`;
const ReviewSection = styled.section`padding: 2rem 0 0;`;
const SectionBar = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 1rem;
  flex-wrap: wrap; margin-bottom: 1.4rem;
  h2 { color: var(--kc-text); font-size: clamp(1.45rem, 3vw, 2.1rem); margin: 0; letter-spacing: -.035em; }
  p { color: var(--kc-muted); margin: .45rem 0 0; font-size: .85rem; }
`;
const SmallButton = styled.button`
  display: inline-flex; gap: .45rem; align-items: center; justify-content: center;
  color: var(--kc-text); background: var(--kc-panel); border: 1px solid var(--kc-line);
  border-radius: 12px; padding: .75rem .95rem; font-weight: 700;
  min-height: 44px;
  &:hover:not(:disabled) { background: var(--kc-hover); }
  &:disabled { opacity: .5; cursor: not-allowed; }
`;
const ReviewControls = styled.div`
  display: flex; flex-wrap: wrap; align-items: center; gap: .6rem;
`;
const MotionButton = styled(SmallButton)`
  @media(prefers-reduced-motion: reduce) { display: none; }
`;
const Refresh = styled(SmallButton)`
  &[aria-busy="true"] { opacity: 1; }
`;
const RefreshIcon = styled.span`
  display: grid; place-items: center;
`;
const Spinner = styled.span`
  width: ${({ $compact }) => $compact ? "17px" : "23px"};
  height: ${({ $compact }) => $compact ? "17px" : "23px"}; border-radius: 50%;
  border: 2px solid var(--kc-track); border-top-color: var(--kc-accent);
  ${({ $compact }) => $compact && css`border-right-color: var(--kc-accent); flex-shrink: 0;`}
  animation: ${spin} .8s linear infinite;
  @media(prefers-reduced-motion: reduce) { animation: none; }
`;
const ReviewGrid = styled.div`
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.25rem;
  @media(max-width: 900px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  @media(max-width: 560px) { grid-template-columns: minmax(0, 1fr); }
`;
const ReviewCard = styled.article`
  display: flex; flex-direction: column; min-width: 0; gap: 1.2rem;
  padding: clamp(1.05rem, 2.4vw, 1.65rem);
  border-radius: 24px; border: 1px solid var(--kc-line);
  background: var(--kc-panel-gradient); box-shadow: var(--kc-shadow);
  transition: transform .2s ease, box-shadow .2s ease;
  @media(hover: hover) { &:hover { transform: translateY(-3px); } }
  @media(prefers-reduced-motion: reduce) { transition: none; &:hover { transform: none; } }
`;
const marqueeLoop = keyframes`
  from { transform: translateX(0); }
  to { transform: translateX(-25%); }
`;
const MarqueeTrack = styled.div`
  display: flex;
  width: max-content;
  direction: ltr;
  animation: ${marqueeLoop} ${({ $duration }) => $duration}s linear infinite;
  will-change: transform;
  @media(prefers-reduced-motion: reduce) {
    display: block;
    width: 100%;
    animation: none;
    transform: none;
    will-change: auto;
  }
`;
const Marquee = styled.div`
  position: relative;
  min-width: 0;
  overflow: hidden;
  padding: .35rem 0 1.2rem;
  @media(hover: hover) {
    &:hover > ${MarqueeTrack} { animation-play-state: paused; }
  }
  &:focus-within > ${MarqueeTrack} { animation-play-state: paused; }
  @media(prefers-reduced-motion: reduce) {
    padding: 0;
    overflow: visible;
  }
`;
const MarqueeGroup = styled.div`
  display: flex;
  align-items: stretch;
  flex: 0 0 auto;
  gap: 1.25rem;
  padding-right: 1.25rem;
  > ${ReviewCard} {
    flex: 0 0 auto;
    width: clamp(260px, 30vw, 380px);
    min-width: 0;
  }
  @media(max-width: 560px) {
    > ${ReviewCard} { width: min(340px, calc(100vw - 2rem)); }
  }
  @media(prefers-reduced-motion: reduce) {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    padding: 0;
    &[aria-hidden="true"] { display: none; }
    > ${ReviewCard} { width: auto; }
    @media(max-width: 900px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    @media(max-width: 560px) { grid-template-columns: minmax(0, 1fr); }
  }
`;
const ReviewTop = styled.div`
  display: flex; align-items: center; gap: .85rem;
  > svg { flex-shrink: 0; align-self: start; color: var(--kc-accent); opacity: .7; }
`;
const AvatarWell = styled.div`
  position: relative; flex: 0 0 58px; width: 58px; height: 58px; overflow: hidden;
  border-radius: 18px; display: grid; place-items: center;
  color: var(--kc-text); background: var(--kc-hover); font-size: 1.15rem; font-weight: 850;
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
`;
const Reviewer = styled.div`
  flex: 1; min-width: 0;
  h3 { color: var(--kc-text); margin: 0 0 .25rem; font-size: 1.05rem; }
  time { color: var(--kc-muted); font-size: .8rem; }
`;
const Rating = styled.div`
  display: flex; gap: .65rem; align-items: center; flex-wrap: wrap;
  span { color: var(--kc-accent); font-size: 1.12rem; letter-spacing: .08em; }
  i { color: var(--kc-muted); font-style: normal; opacity: .45; }
  strong { font-size: .8rem; color: var(--kc-muted); font-variant-numeric: tabular-nums; }
`;
const ReviewText = styled.blockquote`
  flex: 1; margin: 0; color: var(--kc-text); font-size: 1rem; line-height: 1.76;
  white-space: pre-wrap; overflow-wrap: anywhere;
`;
const ReviewFooter = styled.div`
  border-top: 1px solid var(--kc-line); padding-top: .9rem;
  color: var(--kc-muted); font-size: .78rem; font-weight: 650;
`;
const Status = styled.div`
  display: flex; flex-direction: column; gap: .85rem; align-items: center;
  text-align: center; padding: clamp(2rem, 5vw, 3.5rem) 1rem;
  border: 1px solid var(--kc-line); border-radius: 22px;
  background: var(--kc-panel); color: var(--kc-muted);
  h3 { color: var(--kc-text); margin: 0; font-size: 1.1rem; }
  p { margin: 0; }
  > svg { color: var(--kc-accent); }
`;
const Pagination = styled.nav`
  display: flex; justify-content: center; align-items: center; flex-wrap: wrap;
  gap: .85rem; margin-top: 1.5rem; color: var(--kc-muted); font-size: .88rem;
`;
const Submission = styled.div`
  margin-top: clamp(2.5rem, 6vw, 4rem); scroll-margin-top: 100px;
`;
const LoginPanel = styled.div`
  padding: clamp(1.4rem, 4vw, 2.5rem); border-radius: 26px;
  background: var(--kc-panel-gradient); border: 1px solid var(--kc-line); box-shadow: var(--kc-shadow);
  h2 { color: var(--kc-text); font-size: clamp(1.65rem, 3.5vw, 2.6rem); letter-spacing: -.035em; margin: .65rem 0; }
  p { max-width: 630px; line-height: 1.7; color: var(--kc-muted); margin: 0 0 1.35rem; }
`;
const PrimaryLink = styled(Link)`
  display: inline-flex; align-items: center; justify-content: center;
  color: #1c100b; border-radius: 14px;
  padding: .9rem 1.25rem; font-weight: 850;
  background: #d6b69f; &:hover { background: #ead0b5; }
`;
