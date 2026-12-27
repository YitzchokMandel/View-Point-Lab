/** Sends the customer to a Stripe page. Returns a message only if that fails. */
export async function openBillingPage(endpoint: string, body?: object): Promise<string | null> {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    const data: { url?: string; message?: string } = await response.json();
    if (!response.ok || !data.url) return data.message ?? "Something went wrong. Try again.";
    window.location.assign(data.url);
    return null;
  } catch {
    return "We couldn't connect. Check your internet and try again.";
  }
}
