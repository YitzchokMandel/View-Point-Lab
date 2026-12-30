// Starts the site on our own small server. Next.js can't keep WebSocket connections open by itself.
//   npm run dev    while building the site
//   npm start      the finished site, after npm run build
import { createServer } from "node:http";

const dev = process.argv[2] === "dev";
process.env.NODE_ENV = dev ? "development" : "production"; // Must be set before Next.js loads.
const port = Number(process.env.PORT) || 3000;

const { default: next } = await import("next");
const app = next({ dev, port });
const handle = app.getRequestHandler();
await app.prepare();

const server = createServer((request, response) => handle(request, response));
// Pages of shared boards open a line to /live. src/lib/live.ts decides who may connect.
// Next.js looks after every other WebSocket itself.
server.on("upgrade", (request, line, head) => {
  if (request.url?.split("?")[0] !== "/live") return;
  if (globalThis.traloLive) globalThis.traloLive.connect(request, line, head);
  else line.destroy();
});
server.on("error", (error) => {
  console.error(error.code === "EADDRINUSE" ? `Port ${port} is already in use. Is the site already running?` : error);
  process.exit(1);
});
server.listen(port, () => console.log(`Tralo is running at http://localhost:${port}`));
