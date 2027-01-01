"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { presentAlert } from "@/lib/adminAlerts";
import { todayKey } from "@/lib/nepalTime";
import { followUpService } from "@/services/followUpService";

/** Nepal hours at which due follow-ups are announced: four times a day, every day until handled. */
const REMINDER_HOURS = [10, 13, 16, 19];
const SEEN_KEY = "admin.followUps.lastReminder";
const NPT_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;

/** The reminder that should have been given by now ("2027-01-08:13"), or null before the first. */
function currentSlot(): string | null {
  const hour = new Date(Date.now() + NPT_OFFSET_MS).getUTCHours();
  const passed = REMINDER_HOURS.filter((h) => h <= hour);
  return passed.length ? `${todayKey()}:${passed[passed.length - 1]}` : null;
}

/**
 * Reminds the admin of follow-ups whose day has come. A reminder missed while
 * the panel was closed is given when it is next opened; tabs share one memory,
 * so each reminder sounds once per browser.
 */
export default function FollowUpReminders() {
  const router = useRouter();
  useEffect(() => {
    let checking = false;
    const check = async () => {
      const slot = currentSlot();
      if (!slot || checking) return;
      try {
        if (localStorage.getItem(SEEN_KEY) === slot) return;
        checking = true;
        const { data } = await followUpService.due();
        if (localStorage.getItem(SEEN_KEY) === slot) return; // another tab was quicker
        localStorage.setItem(SEEN_KEY, slot);
        if (!data.length) return;
        const names = data.slice(0, 3).map((n) => n.parentName).join(", ");
        void presentAlert(
          {
            kind: "follow-up",
            title: data.length === 1 ? "Follow-up due" : `${data.length} follow-ups due`,
            body: data.length === 1
              ? `Call ${data[0].parentName} on ${data[0].parentPhone}.`
              : `Call ${names}${data.length > 3 ? ` and ${data.length - 3} more` : ""}.`,
            href: "/admin/follow-ups?show=due",
            tag: `follow-up:${slot}`,
          },
          { navigate: (href) => router.push(href) },
        );
      } catch {
        /* offline or storage unavailable: tried again in a minute */
      } finally {
        checking = false;
      }
    };
    void check();
    const timer = setInterval(check, 60_000);
    const onVisible = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);
  return null;
}
