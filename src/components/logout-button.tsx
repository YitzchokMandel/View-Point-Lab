"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className="nav-item"
      onClick={async () => {
        setBusy(true);
        const { error } = await authClient.signOut();
        if (error) {
          setBusy(false);
          alert("We couldn't log you out. Try again.");
          return;
        }
        // A full page load clears everything the browser was showing.
        window.location.assign("/login");
      }}
    >
      <LogOut aria-hidden className="size-5" />
      <span className="sr-only sm:not-sr-only">Log out</span>
    </button>
  );
}
