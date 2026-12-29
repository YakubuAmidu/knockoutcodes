import { useCallback, useEffect, useRef, useState } from "react";
import { connectSocket, socket } from "../../utils/socket.js";

const CHANGE_EVENT = "testimonials:changed";
const COALESCE_MS = 100;
const MIN_MANUAL_FEEDBACK_MS = 650;
const OFFLINE_REFRESH_MS = 8000;
const CONNECTED_RECONCILE_MS = 30000;

// The socket carries an invalidation signal only, never testimonial or user data.
// Every refresh uses the existing HTTP endpoint and its authorization rules.
export function useTestimonialLiveUpdates(load, enabled = true) {
  const refreshRef = useRef(null);
  const backgroundRef = useRef(null);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const refresh = useCallback(() => refreshRef.current?.(), []);
  const refreshInBackground = useCallback(() => backgroundRef.current?.(), []);

  useEffect(() => {
    // Loading on entry, reconnect and automatic updates must not activate the refresh button.
    setManualRefreshing(false);
    if (!enabled) return undefined;

    let active = true;
    let inFlight = null;
    let queued = false;
    let manualPending = false;
    let manualRunning = false;
    let manualStartedAt = 0;
    let manualFeedbackTimer = null;
    let timer = null;
    let lastStarted = 0;

    function schedule() {
      if (!active) return;
      if (inFlight) {
        queued = true;
        return;
      }
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        void run();
      }, COALESCE_MS);
    }

    function requestManual() {
      if (!active || manualPending || manualRunning || manualFeedbackTimer !== null) return;
      manualStartedAt = performance.now();
      setManualRefreshing(true);
      if (inFlight) {
        // A click must result in a fresh request even if a background GET is already running.
        manualPending = true;
        return;
      }
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      queued = false;
      void run(true);
    }

    function finishManualFeedback() {
      // A fast API response must still give the clicked button a visible loading state.
      // Only the feedback is held; data and subsequent live updates are never delayed.
      const remaining = MIN_MANUAL_FEEDBACK_MS - (performance.now() - manualStartedAt);
      if (remaining <= 0) {
        setManualRefreshing(false);
        return;
      }
      manualFeedbackTimer = window.setTimeout(() => {
        manualFeedbackTimer = null;
        if (active) setManualRefreshing(false);
      }, remaining);
    }

    async function run(manual = false) {
      if (!active || inFlight) return;
      const controller = new AbortController();
      inFlight = controller;
      manualRunning = manual;
      lastStarted = Date.now();
      try {
        await load(controller.signal);
      } catch {
        // Fetch actions report their own errors. Never leave an unhandled promise.
      } finally {
        if (inFlight === controller) inFlight = null;
        if (active) {
          manualRunning = false;
          if (manual) finishManualFeedback();
          if (manualPending) {
            manualPending = false;
            queued = false;
            void run(true);
          } else if (queued) {
            queued = false;
            schedule();
          }
        }
      }
    }

    const onVisible = () => {
      if (document.visibilityState !== "hidden") schedule();
    };

    refreshRef.current = requestManual;
    backgroundRef.current = schedule;
    socket.on(CHANGE_EVENT, schedule);
    socket.on("connect", schedule);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onVisible);
    // AppShell owns the shared connection; do not disconnect it on page unmount.
    try {
      connectSocket();
    } catch {
      // HTTP reconciliation remains available even if sockets cannot connect.
    }

    const interval = window.setInterval(() => {
      if (document.visibilityState === "hidden" || inFlight) return;
      const threshold = socket.connected ? CONNECTED_RECONCILE_MS : OFFLINE_REFRESH_MS;
      if (Date.now() - lastStarted >= threshold) schedule();
    }, 4000);

    void run();

    return () => {
      active = false;
      refreshRef.current = null;
      backgroundRef.current = null;
      if (timer !== null) window.clearTimeout(timer);
      if (manualFeedbackTimer !== null) window.clearTimeout(manualFeedbackTimer);
      window.clearInterval(interval);
      inFlight?.abort();
      socket.off(CHANGE_EVENT, schedule);
      socket.off("connect", schedule);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [load, enabled]);

  return { refresh, refreshInBackground, manualRefreshing };
}
