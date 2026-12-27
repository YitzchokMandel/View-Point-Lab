"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className="py-2 hover:text-accent"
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
      Log out
    </button>
  );
}
