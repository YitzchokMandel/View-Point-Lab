/** Runs once when the server starts: creates or updates the database tables, and gets ready for live connections. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { runMigrations } = await import("./db");
    runMigrations();
    await import("./lib/live"); // Lets server.mjs find it.
  }
}
