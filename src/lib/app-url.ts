/** The site's own address, without a trailing slash. */
export const APP_URL = (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
