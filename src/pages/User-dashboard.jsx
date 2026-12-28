import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, GraduationCap, ShoppingBag, ReceiptText, ClipboardList, MessageSquare, UserRound, ShieldCheck, MonitorSmartphone, ArrowUpRight, RefreshCw } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import styled from "styled-components";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import { fetchMyEnrollments } from "../reducers/enrollment/enrollmentActions";
import { useToast } from "../components/Toast";

import {
  userDashboardRequest,
  userDashboardSuccess,
  userDashboardFail,
  setDashboardTimeRange,
  markNotificationRead,
} from "../reducers/userDashboard/userDashboardActions";

import axiosInstance from "../../utils/axiosInstance";

const clampPercent = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
};

const safeArray = (value) => (Array.isArray(value) ? value : []);

const fallbackNextSteps = [
  {
    title: "Continue your strongest lesson",
    desc: "Open your course library and finish the next lesson today.",
    action: "Continue Training",
    to: "/my-courses",
  },
  {
    title: "Build your boxing IQ",
    desc: "Review technique, footwork, defense, and champion habits.",
    action: "View Courses",
    to: "/courses",
  },
  {
    title: "Ask for support",
    desc: "Need help with access, payments, or a course? Contact the team.",
    action: "Contact Support",
    to: "/contact",
  },
];

const fallbackActivity = [
  {
    title: "Dashboard opened",
    desc: "Your KnockoutCodes training command center is ready.",
  },
  {
    title: "Progress tracking active",
    desc: "Your streak, lessons, saved items, and updates will appear here.",
  },
];

const quickActions = [
  { title: "My eBooks", desc: "Purchased digital editions", to: "/my-ebooks", icon: BookOpen },
  { title: "My Courses", desc: "Your unlocked training", to: "/my-courses", icon: GraduationCap },
  { title: "My Products", desc: "Your purchased products", to: "/dashboard/products", icon: ShoppingBag },
  { title: "My Orders", desc: "Order and payment history", to: "/dashboard/my-orders", icon: ReceiptText },
  { title: "My Enrollments", desc: "Your course access", to: "/enrollment", icon: ClipboardList },
  { title: "My Messages", desc: "Your conversations", to: "/my-messages", icon: MessageSquare },
  { title: "My Profile", desc: "Account and appearance", to: "/user-profile", icon: UserRound },
  { title: "Sign-in & Security", desc: "Authentication settings", to: "/sign-in-methods", icon: ShieldCheck },
  { title: "Manage Devices", desc: "Connected devices", to: "/manage-devices", icon: MonitorSmartphone },
];

const recommendedItems = [
  {
    title: "Explore boxing courses",
    type: "Training",
    desc: "Find a program for your current level.",
    to: "/courses",
  },
  {
    title: "Beginner Boxer Blueprint",
    type: "E-Book",
    desc: "A clean roadmap for building boxing discipline.",
    to: "/ebooks",
  },
  {
    title: "1-on-1 Coaching",
    type: "Coaching",
    desc: "Get direct help sharpening your training plan.",
    to: "/coachings",
  },
];

export default function UserDashboard() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { showToast } = useToast();

  const { user } = useAuth();
  const [refreshVersion, setRefreshVersion] = useState(0);
  const hasFetchedRef = useRef(false);
  const hasFetchedEnrollments = useRef(false);

  const {
    loading,
    error,
    timeRange,
    stats = {},
    notifications = [],
    recentActivity = [],
    nextSteps = [],
  } = useSelector((state) => state.userDashboard || {});

  const {
    myEnrollments = [],
    loading: enrollLoading,
    error: enrollError,
  } = useSelector((state) => state.enrollment || {});

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  }, []);

  const progressPercent = clampPercent(stats?.progressPercent);

  const unreadNotifications = useMemo(
    () => safeArray(notifications).filter((n) => !n?.read).length,
    [notifications],
  );

  const activeEnrollments = useMemo(
    () =>
      safeArray(myEnrollments).filter((en) => {
        const status = String(en?.status || "active").toLowerCase();
        return status !== "cancelled" && status !== "expired";
      }),
    [myEnrollments],
  );

  const premiumNextSteps = useMemo(() => {
    const list = safeArray(nextSteps);
    return list.length ? list : fallbackNextSteps;
  }, [nextSteps]);

  const premiumActivity = useMemo(() => {
    const list = safeArray(recentActivity);
    return list.length ? list : fallbackActivity;
  }, [recentActivity]);

  useEffect(() => {
    const controller = new AbortController();

    const fetchDashboard = async () => {
      dispatch(userDashboardRequest());

      try {
        const res = await axiosInstance.get(`/dashboard?range=${["7d", "30d", "90d"].includes(timeRange) ? timeRange : "7d"}`, {
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;
        dispatch(userDashboardSuccess(res.data));

        if (!hasFetchedRef.current) {
          showToast("Dashboard loaded", "success");
          hasFetchedRef.current = true;
        }
      } catch (err) {
        const canceled =
          err?.name === "CanceledError" || err?.code === "ERR_CANCELED";
        if (canceled || controller.signal.aborted) return;

        const message =
          err?.response?.data?.message ||
          err?.message ||
          "Failed to load dashboard.";

        dispatch(userDashboardFail(message));
      }
    };

    fetchDashboard();

    return () => controller.abort();
  }, [dispatch, showToast, timeRange, refreshVersion]);

  useEffect(() => {
    const handleAuthExpired = (e) => {
      showToast(e.detail?.message || "Session expired", "error");
      navigate("/login");
    };

    window.addEventListener("kc:auth-expired", handleAuthExpired);
    return () =>
      window.removeEventListener("kc:auth-expired", handleAuthExpired);
  }, [navigate, showToast]);

  useEffect(() => {
    if (hasFetchedEnrollments.current) return;
    hasFetchedEnrollments.current = true;
    dispatch(fetchMyEnrollments());
  }, [dispatch]);

  useEffect(() => {
    if (error) showToast(error, "error");
  }, [error, showToast]);

  useEffect(() => {
    if (enrollError) showToast(enrollError, "error");
  }, [enrollError, showToast]);

  const onChangeRange = (range) => {
    if (range === timeRange) return;
    dispatch(setDashboardTimeRange(range));
  };

  const getCourseFromEnrollment = (en) =>
    en?.course || en?.courseId || en?.courseRef || null;

  const getCourseId = (en) => {
    const course = getCourseFromEnrollment(en);
    return course?._id || course?.id || en?.courseId || en?.course?._id || "";
  };

  const continueCourse = (en) => {
    const courseId = getCourseId(en);

    if (!courseId) {
      showToast("Course id missing. Please contact support.", "error");
      return;
    }

    navigate(`/course-player/${courseId}`);
  };

  const openFirstCourse = () => {
    if (activeEnrollments.length) {
      continueCourse(activeEnrollments[0]);
      return;
    }

    navigate("/courses");
  };

  const onOpenNotification = (item) => {
    const id = item?.id || item?._id;
    if (id) dispatch(markNotificationRead(id));
    showToast("Marked as read", "success");
  };

  return (
    <Page>
      <Shell>
        <Hero
          as={motion.section}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
        >
          <HeroContent>
            <Eyebrow>My training dashboard</Eyebrow>
            <Title>
              {greeting}{user?.name ? ", " + String(user.name).trim().split(/\s+/)[0] : ""}.
            </Title>
            <Subtitle>
              Continue your boxing journey, access your purchases and manage your account.
            </Subtitle>

            <HeroActions>
              <PrimaryButton type="button" onClick={openFirstCourse}>
                Continue Training
              </PrimaryButton>
              <GhostButton type="button" onClick={() => navigate("/my-ebooks")}><BookOpen size={17}/> My eBooks</GhostButton>
              <GhostButton type="button" onClick={() => setRefreshVersion(v => v + 1)} disabled={loading}><RefreshCw size={16}/> {loading ? "Refreshing…" : "Refresh dashboard"}</GhostButton>
            </HeroActions>
          </HeroContent>

          <HeroPanel>
            <PanelLabel>Progress Control</PanelLabel>

            <RangeRow>
              {["7d", "30d", "90d"].map((range) => (
                <RangeButton
                  key={range}
                  type="button"
                  $active={(["7d", "30d", "90d"].includes(timeRange) ? timeRange : "7d") === range}
                  aria-pressed={(["7d", "30d", "90d"].includes(timeRange) ? timeRange : "7d") === range}
                  onClick={() => onChangeRange(range)}
                >
                  {range.toUpperCase()}
                </RangeButton>
              ))}
            </RangeRow>

            <ProgressBox>
              <ProgressHead>
                <span>Training Progress</span>
                <strong>{progressPercent}%</strong>
              </ProgressHead>

              <ProgressTrack>
                <ProgressFill style={{ width: `${progressPercent}%` }} />
              </ProgressTrack>

              <ProgressMeta>
                <MetaPill>{stats?.streakDays ?? 0} Day Streak</MetaPill>
                <MetaPill>{stats?.completedCount ?? 0} Completed</MetaPill>
              </ProgressMeta>
            </ProgressBox>
          </HeroPanel>
        </Hero>

        <StatsGrid>
          <StatCard>
            <StatLabel>Streak</StatLabel>
            <StatValue>{stats?.streakDays ?? 0}</StatValue>
            <StatText>Days of discipline</StatText>
          </StatCard>

          <StatCard>
            <StatLabel>Completed</StatLabel>
            <StatValue>{stats?.completedCount ?? 0}</StatValue>
            <StatText>Lessons, drills, or tasks</StatText>
          </StatCard>

          <StatCard>
            <StatLabel>Saved</StatLabel>
            <StatValue>{stats?.savedCount ?? 0}</StatValue>
            <StatText>Favorites and saved items</StatText>
          </StatCard>

          <StatCard>
            <StatLabel>Unread</StatLabel>
            <StatValue>{unreadNotifications}</StatValue>
            <StatText>Important updates</StatText>
          </StatCard>
        </StatsGrid>

        <SectionHeading>My account</SectionHeading>
        <QuickActionsGrid>
          {quickActions.map((item) => (
            <QuickActionCard type="button" key={item.title} onClick={() => navigate(item.to)}>
              <QuickIcon><item.icon size={23} strokeWidth={1.8}/><ArrowUpRight size={17}/></QuickIcon>
              <QuickTitle>{item.title}</QuickTitle>
              <QuickDesc>{item.desc}</QuickDesc>
            </QuickActionCard>
          ))}
        </QuickActionsGrid>

        <MainGrid>
          <LeftColumn>
            <Panel>
              <PanelHeader>
                <div>
                  <PanelTitle>Purchased Courses</PanelTitle>
                  <PanelSub>
                    Your unlocked KnockoutCodes training library.
                  </PanelSub>
                </div>

                <SmallButton
                  type="button"
                  onClick={() => dispatch(fetchMyEnrollments())}
                >
                  Refresh
                </SmallButton>
              </PanelHeader>

              {enrollLoading ? (
                <EmptyState>Loading your courses...</EmptyState>
              ) : null}

              {!enrollLoading && enrollError ? (
                <EmptyState>
                  Could not load enrollments. Try refreshing.
                </EmptyState>
              ) : null}

              {!enrollLoading && !enrollError && !activeEnrollments.length ? (
                <EmptyState>
                  No purchased courses yet. Start with one powerful course
                  today.
                </EmptyState>
              ) : null}

              {!enrollLoading && !enrollError && activeEnrollments.length ? (
                <CourseGrid>
                  {activeEnrollments.map((en, idx) => {
                    const course = getCourseFromEnrollment(en);
                    const key =
                      en?._id ||
                      course?._id ||
                      `${en?.user || "user"}-${getCourseId(en) || "course"}-${idx}`;

                    return (
                      <CourseCard key={key}>
                        <CourseTop>
                          <CourseTitle>
                            {course?.title || "KnockoutCodes Course"}
                          </CourseTitle>
                          <CourseBadge>Owned</CourseBadge>
                        </CourseTop>

                        <CourseDesc>
                          {course?.description
                            ? `${String(course.description).slice(0, 135)}...`
                            : "Open your training and continue where you left off."}
                        </CourseDesc>

                        <CourseMeta>
                          <CoursePill>
                            Plan: {en?.plan || course?.plan || "Standard"}
                          </CoursePill>
                          <CoursePill>
                            Status: {en?.status || "Active"}
                          </CoursePill>
                        </CourseMeta>

                        <CourseActions>
                          <PrimaryButton
                            type="button"
                            onClick={() => continueCourse(en)}
                          >
                            Continue
                          </PrimaryButton>
                          <GhostButton
                            type="button"
                            onClick={() => navigate("/my-courses")}
                          >
                            My Courses
                          </GhostButton>
                        </CourseActions>
                      </CourseCard>
                    );
                  })}
                </CourseGrid>
              ) : null}
            </Panel>

            <Panel>
              <PanelTitle>Lessons & Curriculum Progress</PanelTitle>
              <PanelSub>
                Review your learning progress and continue your courses.
              </PanelSub>

              <InfoGrid>
                <InfoCard>
                  <InfoLabel>Next Lesson</InfoLabel>
                  <InfoValue>
                    {stats?.nextLessonTitle || "Start your next lesson"}
                  </InfoValue>
                  <SmallButton
                    type="button"
                    onClick={() => navigate("/my-courses")}
                  >
                    My Courses
                  </SmallButton>
                </InfoCard>

                <InfoCard>
                  <InfoLabel>Curriculum</InfoLabel>
                  <InfoValue>
                    {stats?.curriculumProgress || progressPercent}% complete
                  </InfoValue>
                  <SmallButton
                    type="button"
                    onClick={() => navigate("/curriculum")}
                  >
                    View Path
                  </SmallButton>
                </InfoCard>

                <InfoCard>
                  <InfoLabel>Completed Lessons</InfoLabel>
                  <InfoValue>
                    {stats?.completedLessonsCount ?? stats?.completedCount ?? 0}
                  </InfoValue>
                  <SmallButton
                    type="button"
                    onClick={() => navigate("/my-courses")}
                  >
                    Continue
                  </SmallButton>
                </InfoCard>
              </InfoGrid>
            </Panel>

            <Panel>
              <PanelTitle>My Purchases</PanelTitle>
              <PanelSub>
                Quick access to products, ebooks, and order-related items.
              </PanelSub>

              <InfoGrid>
                <InfoCard>
                  <InfoLabel>E-Books</InfoLabel>
                  <InfoValue>Purchased editions</InfoValue>
                  <SmallButton
                    type="button"
                    onClick={() => navigate("/my-ebooks")}
                  >
                    My eBooks
                  </SmallButton>
                </InfoCard>

                <InfoCard>
                  <InfoLabel>Products</InfoLabel>
                  <InfoValue>Purchased products</InfoValue>
                  <SmallButton
                    type="button"
                    onClick={() => navigate("/dashboard/products")}
                  >
                    My Products
                  </SmallButton>
                </InfoCard>

                <InfoCard>
                  <InfoLabel>Orders</InfoLabel>
                  <InfoValue>Order history</InfoValue>
                  <SmallButton
                    type="button"
                    onClick={() => navigate("/dashboard/my-orders")}
                  >
                    View Orders
                  </SmallButton>
                </InfoCard>
              </InfoGrid>
            </Panel>

            <Panel>
              <PanelTitle>Next Champion Moves</PanelTitle>
              <PanelSub>Simple actions that keep your momentum alive.</PanelSub>

              <ActionGrid>
                {premiumNextSteps.map((step, idx) => (
                  <ActionCard key={`${step?.title || "step"}-${idx}`}>
                    <ActionTitle>{step?.title || "Next step"}</ActionTitle>
                    <ActionDesc>
                      {step?.desc ||
                        step?.description ||
                        "Keep moving forward."}
                    </ActionDesc>
                    <SmallButton
                      type="button"
                      onClick={() => navigate(({ "/lessons": "/my-courses", "/dashboard/orders": "/dashboard/my-orders", "/newsletter": "/contact", "/blog": "/home" })[step?.to] || step?.to || "/my-courses")}
                    >
                      {step?.action || "Open"}
                    </SmallButton>
                  </ActionCard>
                ))}
              </ActionGrid>
            </Panel>

            <Panel>
              <PanelTitle>Recommended For You</PanelTitle>
              <PanelSub>
                Explore available training, books and coaching.
              </PanelSub>

              <RecommendationGrid>
                {recommendedItems.map((item) => (
                  <RecommendationCard key={item.title}>
                    <CourseBadge>{item.type}</CourseBadge>
                    <ActionTitle>{item.title}</ActionTitle>
                    <ActionDesc>{item.desc}</ActionDesc>
                    <SmallButton
                      type="button"
                      onClick={() => navigate(item.to)}
                    >
                      Open
                    </SmallButton>
                  </RecommendationCard>
                ))}
              </RecommendationGrid>
            </Panel>
          </LeftColumn>

          <RightColumn>
            <Panel>
              <PanelTitle>Notifications</PanelTitle>
              <PanelSub>Important updates without the noise.</PanelSub>

              <NotificationList>
                {safeArray(notifications).map((n, idx) => (
                  <NotificationCard
                    key={`notif-${n?._id || n?.id || idx}`}
                    $unread={!n?.read}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenNotification(n)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpenNotification(n);
                      }
                    }}
                  >
                    <NotifTitle>
                      {n?.title || "KnockoutCodes Update"}
                    </NotifTitle>
                    <NotifDesc>
                      {n?.desc || n?.message || "You have a new update."}
                    </NotifDesc>
                    {!n?.read ? <UnreadDot /> : null}
                  </NotificationCard>
                ))}

                {!safeArray(notifications).length && !loading ? (
                  <EmptyState>No notifications right now.</EmptyState>
                ) : null}
              </NotificationList>
            </Panel>

            <Panel>
              <PanelTitle>Coaching</PanelTitle>
              <PanelSub>
                Your private growth and training support area.
              </PanelSub>

              <SideList>
                <SideItem>
                  <SideTitle>Next Session</SideTitle>
                  <SideText>
                    {stats?.nextCoachingSession || "No session booked yet."}
                  </SideText>
                </SideItem>

                <SideItem>
                  <SideTitle>Coaching Status</SideTitle>
                  <SideText>
                    {stats?.coachingStatus || "Available when you are ready."}
                  </SideText>
                </SideItem>
              </SideList>

              <ButtonStack>
                <PrimaryButton
                  type="button"
                  onClick={() => navigate("/coachings")}
                >
                  Book Coaching
                </PrimaryButton>
              </ButtonStack>
            </Panel>

            <Panel>
              <PanelTitle>Saved & Wishlist</PanelTitle>
              <PanelSub>
                Your favorite courses, products, ebooks, and blogs.
              </PanelSub>

              <SideList>
                <SideItem>
                  <SideTitle>Saved Items</SideTitle>
                  <SideText>{stats?.savedCount ?? 0} saved for later.</SideText>
                </SideItem>
                <SideItem>
                  <SideTitle>Wishlist</SideTitle>
                  <SideText>
                    {stats?.wishlistCount ?? 0} items waiting.
                  </SideText>
                </SideItem>
              </SideList>

              <ButtonStack>
                <GhostButton type="button" onClick={() => navigate("/courses")}>
                  Browse Courses
                </GhostButton>
                <GhostButton
                  type="button"
                  onClick={() => navigate("/products")}
                >
                  Browse Products
                </GhostButton>
              </ButtonStack>
            </Panel>

            <Panel>
              <PanelTitle>Newsletter Preferences</PanelTitle>
              <PanelSub>
                Keep receiving useful boxing, training, course, and product
                updates.
              </PanelSub>

              <SideList>
                <SideItem>
                  <SideTitle>Status</SideTitle>
                  <SideText>
                    {stats?.newsletterStatus ||
                      "Preference not available."}
                  </SideText>
                </SideItem>
              </SideList>

              <ButtonStack>
                <GhostButton
                  type="button"
                  onClick={() => navigate("/contact")}
                >
                  Contact about preferences
                </GhostButton>
              </ButtonStack>
            </Panel>

            <Panel>
              <PanelTitle>Recent Activity</PanelTitle>
              <PanelSub>Your latest movement inside KnockoutCodes.</PanelSub>

              <ActivityList>
                {premiumActivity.map((item, idx) => (
                  <ActivityItem key={`${item?.title || "activity"}-${idx}`}>
                    <ActivityDot />
                    <div>
                      <ActivityTitle>{item?.title || "Activity"}</ActivityTitle>
                      <ActivityDesc>
                        {item?.desc || item?.description || "Progress updated."}
                      </ActivityDesc>
                    </div>
                  </ActivityItem>
                ))}
              </ActivityList>
            </Panel>

            <SupportPanel>
              <SupportTitle>Need help?</SupportTitle>
              <SupportText>
                If anything feels blocked, reach out. FAQ, contact, privacy, and
                terms are always one tap away.
              </SupportText>

              <ButtonStack>
                <PrimaryButton
                  type="button"
                  onClick={() => navigate("/contact")}
                >
                  Contact Support
                </PrimaryButton>
                <GhostButton type="button" onClick={() => navigate("/faq")}>
                  FAQ
                </GhostButton>
                <GhostButton type="button" onClick={() => navigate("/privacy")}>
                  Privacy
                </GhostButton>
                <GhostButton type="button" onClick={() => navigate("/terms")}>
                  Terms
                </GhostButton>
              </ButtonStack>
            </SupportPanel>
          </RightColumn>
        </MainGrid>
      </Shell>
    </Page>
  );
}

/* styles: keep all your existing styles, then add these new ones at the bottom */

const SectionHeading = styled.h2`margin:30px 0 0;font-size:1.4rem;letter-spacing:-.035em;`;
const QuickIcon = styled.div`display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--dash-accent);margin-bottom:13px;`;
const QuickActionsGrid = styled.div`
  margin-top: 16px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;

  @media (max-width: 1050px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  @media (max-width: 620px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

const QuickActionCard = styled.button`
  text-align: left;
  padding: 20px;
  border-radius: 20px;
  background: var(--dash-panel);
  color: var(--dash-text);
  border: 1px solid var(--dash-line);
  cursor: pointer;
  box-shadow: var(--dash-shadow);

  &:hover {
    transform: translateY(-2px);
    border-color: rgba(214, 182, 159, 0.42);
    box-shadow: var(--dash-shadow);
  }
`;

const QuickTitle = styled.div`
  font-weight: 950;
`;

const QuickDesc = styled.div`
  margin-top: 6px;
  color: var(--dash-muted);
  line-height: 1.35;
  font-size: 0.88rem;
`;

const InfoGrid = styled.div`
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;

  @media (max-width: 780px) {
    grid-template-columns: 1fr;
  }
`;

const InfoCard = styled.div`
  padding: 14px;
  border-radius: ${({ theme }) => theme.radius.xl};
  background: var(--dash-inset);
  border: 1px solid var(--dash-line);
`;

const InfoLabel = styled.div`
  color: var(--dash-accent);
  font-size: 0.78rem;
  font-weight: 950;
  letter-spacing: 0.12em;
  text-transform: uppercase;
`;

const InfoValue = styled.div`
  margin: 8px 0 12px;
  font-weight: 950;
  color: var(--dash-text);
`;

const RecommendationGrid = styled.div`
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;

  @media (max-width: 860px) {
    grid-template-columns: 1fr;
  }
`;

const RecommendationCard = styled.div`
  padding: 14px;
  border-radius: ${({ theme }) => theme.radius.xl};
  background: var(--dash-inset);
  border: 1px solid var(--dash-line);
`;

const SideList = styled.div`
  margin-top: 13px;
  display: grid;
  gap: 10px;
`;

const SideItem = styled.div`
  padding: 12px;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: var(--dash-inset);
  border: 1px solid var(--dash-line);
`;

const SideTitle = styled.div`
  font-weight: 950;
`;

const SideText = styled.div`
  margin-top: 5px;
  color: var(--dash-muted);
  line-height: 1.4;
`;

const ButtonStack = styled.div`
  margin-top: 13px;
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
`;

const Page = styled.main`
  --dash-bg: ${({theme}) => theme.mode === "light" ? "#f5ede4" : "#20130d"};
  --dash-panel: ${({theme}) => theme.mode === "light" ? "#fff9f2" : "#342116"};
  --dash-inset: ${({theme}) => theme.mode === "light" ? "#f0e3d5" : "#28190f"};
  --dash-accent: ${({theme}) => theme.mode === "light" ? "#885735" : "#d6b69f"};
  --dash-text: ${({theme}) => theme.colors.textPrimary};
  --dash-muted: ${({theme}) => theme.colors.textMuted};
  --dash-line: ${({theme}) => theme.colors.border};
  --dash-shadow: ${({theme}) => theme.mode === "light" ? "0 12px 30px #5a38251a" : "0 16px 36px #0005"};
  --dash-positive: ${({theme}) => theme.mode === "light" ? "#267449" : "#91d7af"};
  --dash-negative: ${({theme}) => theme.mode === "light" ? "#a93636" : "#ff9b9b"};
  --dash-warn: ${({theme}) => theme.mode === "light" ? "#8b5417" : "#ffcf7e"};
  color:var(--dash-text);
  background:radial-gradient(ellipse at 10% 0%,#b9875b23,transparent 44%),var(--dash-bg);
  min-height:100vh;
  & * { box-sizing:border-box; }
  & button:focus-visible, & a:focus-visible, & [tabindex]:focus-visible { outline:2px solid var(--dash-accent); outline-offset:3px; }
`;

const Shell = styled.div`
  width: min(1440px, calc(100% - 40px));
  margin: 0 auto;
  padding: 30px 0 70px;

  @media (max-width: 520px) {
    width: calc(100% - 22px);
    padding-top: 20px;
  }
`;

const Hero = styled.section`
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(320px, 0.75fr);
  gap: 18px;
  padding: clamp(20px,3.5vw,44px);
  border-radius: ${({ theme }) => theme.radius.xl};

  background: radial-gradient(ellipse at 100% 0%,#b9875b33,transparent 65%),var(--dash-panel);

  border: 1px solid var(--dash-line);
  box-shadow: var(--dash-shadow);

  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);

  @media (max-width: 950px) {
    grid-template-columns: 1fr;
  }

  @media (max-width: 520px) {
    padding: 16px;
    gap: 14px;
  }
`;

const HeroContent = styled.div`
  display: grid;
  gap: 12px;
  align-content: center;

  @media (max-width: 520px) {
    gap: 10px;
  }
`;

const HeroActions = styled.div`
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 10px;
`;

const HeroPanel = styled.div`
  padding: 16px;
  border-radius: ${({ theme }) => theme.radius.xl};
  background: var(--dash-inset);
  border: 1px solid var(--dash-line);
`;

const RangeRow = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

/* ================= HERO TEXT ================= */

const Eyebrow = styled.div`
  color: var(--dash-accent);
  font-size: .85rem;
  font-weight: 750;
  letter-spacing: .04em;
`;

const Title = styled.h1`
  margin: 0;
  font-size: clamp(2.3rem, 5vw, 4.2rem);
  letter-spacing:-.05em;
  font-weight: 950;
  line-height: 1.1;
`;

const Subtitle = styled.p`
  margin: 0;
  color: var(--dash-muted);
  line-height: 1.6;
`;

/* ================= HERO ACTIONS ================= */

const PanelLabel = styled.div`
  font-weight: 900;
  color: var(--dash-accent);
  margin-bottom: 10px;
`;

/* ================= RANGE ================= */

const RangeButton = styled.button`
  border: 1px solid
    ${({ $active }) =>
      $active ? "rgba(214,182,159,0.7)" : "var(--dash-line)"};
  background: ${({ $active }) =>
    $active ? "rgba(214,182,159,0.16)" : "var(--dash-inset)"};
  color: var(--dash-text);
  border-radius: ${({ theme }) => theme.radius.pill};
  padding: 9px 13px;
  font-weight: 900;
  cursor: pointer;
`;

/* ================= PROGRESS ================= */

const ProgressBox = styled.div`
  margin-top: 14px;
  padding: 14px;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: var(--dash-inset);
`;

const ProgressHead = styled.div`
  display: flex;
  justify-content: space-between;
  font-weight: 900;
  margin-bottom: 10px;

  strong {
    color: var(--dash-accent);
  }
`;

const ProgressTrack = styled.div`
  height: 10px;
  background: var(--dash-inset);
  border-radius: ${({ theme }) => theme.radius.pill};
  overflow: hidden;
`;

const ProgressFill = styled.div`
  height: 100%;
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.colors.lightBrown},
    ${({ theme }) => theme.colors.ivory}
  );
`;

const ProgressMeta = styled.div`
  margin-top: 10px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

const MetaPill = styled.div`
  padding: 6px 10px;
  border-radius: ${({ theme }) => theme.radius.pill};
  background: var(--dash-inset);
  font-size: 0.85rem;
`;

/* ================= BUTTONS ================= */

const PrimaryButton = styled.button`
  border: none;
  cursor: pointer;
  border-radius: ${({ theme }) => theme.radius.pill};
  padding: 10px 14px;
  font-weight: 900;
  background: linear-gradient(
    135deg,
    ${({ theme }) => theme.colors.lightBrown},
    ${({ theme }) => theme.colors.ivory}
  );
  color: ${({ theme }) => theme.colors.black};

  &:hover {
    transform: translateY(-1px);
  }
`;

const GhostButton = styled.button`
  display:inline-flex;align-items:center;justify-content:center;gap:7px;
  &:disabled { opacity:.65; cursor:wait; }
  border: 1px solid var(--dash-line);
  cursor: pointer;
  border-radius: ${({ theme }) => theme.radius.pill};
  padding: 10px 14px;
  font-weight: 900;
  background: transparent;
  color: var(--dash-text);

  &:hover {
    border-color: var(--dash-accent);
  }
`;

const StatsGrid = styled.div`
  margin-top: 16px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;

  @media (max-width: 900px) {
    grid-template-columns: repeat(2, 1fr);
  }

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
  }
`;

const StatCard = styled.div`
  padding: 16px;
  border-radius: ${({ theme }) => theme.radius.xl};
  background: var(--dash-panel);
  border: 1px solid var(--dash-line);
  box-shadow: var(--dash-shadow);
`;

const StatLabel = styled.div`
  color: var(--dash-accent);
  font-weight: 900;
  font-size: 0.8rem;
  letter-spacing: 0.12em;
`;

const StatValue = styled.div`
  margin-top: 6px;
  font-size: 1.8rem;
  font-weight: 950;
`;

const StatText = styled.div`
  margin-top: 4px;
  color: var(--dash-muted);
  font-size: 0.9rem;
`;

const MainGrid = styled.div`
  margin-top: 14px;
  display: grid;
  grid-template-columns: minmax(0,1.25fr) minmax(0,.75fr);
  gap: 14px;

  @media (max-width: 950px) {
    grid-template-columns: 1fr;
  }
`;

const LeftColumn = styled.div`
  display: grid;
  gap: 14px;
`;

const RightColumn = styled.div`
  display: grid;
  gap: 14px;
`;

const Panel = styled.div`
  min-width:0;
  padding: clamp(16px,2vw,24px);
  border-radius: ${({ theme }) => theme.radius.xl};
  background: var(--dash-panel);
  border: 1px solid var(--dash-line);
  box-shadow: var(--dash-shadow);
`;

const PanelTitle = styled.div`
  font-size:1.2rem;
  letter-spacing:-.025em;
  font-weight: 850;
  font-size: 1.1rem;
`;

const PanelSub = styled.div`
  margin-top: 6px;
  color: var(--dash-muted);
  font-size: 0.95rem;
`;

const PanelHeader = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  flex-wrap: wrap;
`;

const CourseGrid = styled.div`
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;

  @media (max-width: 760px) {
    grid-template-columns: 1fr;
  }
`;

const CourseCard = styled.article`
  padding: 15px;
  border-radius: ${({ theme }) => theme.radius.xl};
  background: var(--dash-inset);
  border: 1px solid var(--dash-line);
`;

const CourseTop = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 10px;
`;

const CourseTitle = styled.h3`
  margin: 0;
  font-size: 1.05rem;
  font-weight: 950;
`;

const CourseBadge = styled.span`
  flex: 0 0 auto;
  padding: 6px 10px;
  border-radius: ${({ theme }) => theme.radius.pill};
  background: rgba(214, 182, 159, 0.13);
  border: 1px solid rgba(214, 182, 159, 0.25);
  font-weight: 900;
`;

const CourseDesc = styled.p`
  color: var(--dash-muted);
  line-height: 1.5;
`;

const CourseMeta = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

const CoursePill = styled.span`
  padding: 7px 9px;
  border-radius: ${({ theme }) => theme.radius.pill};
  background: var(--dash-inset);
  color: var(--dash-muted);
  font-size: 0.88rem;
`;

const CourseActions = styled.div`
  margin-top: 12px;
  display: flex;
  gap: 9px;
  flex-wrap: wrap;
`;

const SmallButton = styled(GhostButton)`
  padding: 9px 12px;
  font-size: 0.88rem;
`;

const EmptyState = styled.div`
  margin-top: 13px;
  padding: 14px;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: var(--dash-inset);
  color: var(--dash-muted);
`;

const ActionGrid = styled.div`
  margin-top: 14px;
  display: grid;
  gap: 10px;
`;

const ActionCard = styled.div`
  padding: 13px;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: var(--dash-inset);
  border: 1px solid var(--dash-line);

  &:hover {
    transform: translateY(-1px);
    border-color: var(--dash-line);
  }
`;

const ActionTitle = styled.div`
  margin-top: 5px;
  font-weight: 950;
`;

const ActionDesc = styled.div`
  margin: 6px 0 12px;
  color: var(--dash-muted);
  line-height: 1.45;
`;

/* ================= NOTIFICATIONS ================= */

const NotificationList = styled.div`
  margin-top: 13px;
  display: grid;
  gap: 10px;
`;

const NotificationCard = styled.div`
  position: relative;
  cursor: pointer;
  padding: 13px 34px 13px 13px;
  border-radius: ${({ theme }) => theme.radius.lg};

  background: ${({ $unread }) =>
    $unread ? "rgba(214,182,159,0.10)" : "var(--dash-inset)"};

  border: 1px solid
    ${({ $unread }) =>
      $unread ? "rgba(214,182,159,0.28)" : "var(--dash-line)"};

  &:hover {
    transform: translateY(-1px);
    border-color: var(--dash-line);
  }
`;

const NotifTitle = styled.div`
  font-weight: 950;
`;

const NotifDesc = styled.div`
  margin-top: 6px;
  color: var(--dash-muted);
  line-height: 1.4;
`;

const UnreadDot = styled.div`
  position: absolute;
  top: 14px;
  right: 14px;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: var(--dash-accent);
  box-shadow: 0 0 0 5px rgba(214, 182, 159, 0.12);
`;

/* ================= ACTIVITY ================= */

const ActivityList = styled.div`
  margin-top: 13px;
  display: grid;
  gap: 12px;
`;

const ActivityItem = styled.div`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
`;

const ActivityDot = styled.div`
  width: 11px;
  height: 11px;
  margin-top: 5px;
  border-radius: 999px;
  background: var(--dash-accent);
`;

const ActivityTitle = styled.div`
  font-weight: 950;
`;

const ActivityDesc = styled.div`
  margin-top: 4px;
  color: var(--dash-muted);
`;

/* ================= SUPPORT ================= */

const SupportPanel = styled.div`
  padding: 17px;
  border-radius: ${({ theme }) => theme.radius.xl};

  background: var(--dash-panel);

  border: 1px solid rgba(214, 182, 159, 0.18);
  box-shadow: var(--dash-shadow);
`;

const SupportTitle = styled.div`
  font-size: 1.1rem;
  font-weight: 950;
`;

const SupportText = styled.div`
  margin-top: 6px;
  color: var(--dash-muted);
  line-height: 1.5;
`;
