/** Runs once when the server starts: creates or updates the database tables. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { runMigrations } = await import("./db");
    runMigrations();
  }
}
