import { chromium } from "playwright";
import { spawn, type ChildProcess } from "child_process";
import fs from "fs";
import path from "path";
import sharp from "sharp";
import GIFEncoder from "gif-encoder-2";

const DOCS_IMAGES_DIR = path.resolve(process.cwd(), "docs/images");

async function isPortOpen(port: number): Promise<boolean> {
  try {
    const res = await fetch(`http://localhost:${port}/`, { method: "HEAD" });
    return res.status < 500;
  } catch {
    return false;
  }
}

async function waitForServer(url: string, timeoutMs = 30000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // wait and retry
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  throw new Error(`Timeout waiting for server at ${url}`);
}

async function main() {
  if (!fs.existsSync(DOCS_IMAGES_DIR)) {
    fs.mkdirSync(DOCS_IMAGES_DIR, { recursive: true });
  }

  const childProcesses: ChildProcess[] = [];

  // Ensure API is running
  const apiRunning = await isPortOpen(4000);
  if (!apiRunning) {
    console.log("Starting API server on port 4000...");
    const apiProc = spawn("npx", ["tsx", "apps/api/src/index.ts"], {
      stdio: "pipe",
      shell: true,
      env: { ...process.env, NODE_ENV: "development" },
    });
    childProcesses.push(apiProc);
  }

  // Ensure Web is running
  const webRunning = await isPortOpen(5173);
  if (!webRunning) {
    console.log("Starting Web dev server on port 5173...");
    const webProc = spawn("npx", ["vite", "--port", "5173"], {
      cwd: path.resolve(process.cwd(), "apps/web"),
      stdio: "pipe",
      shell: true,
    });
    childProcesses.push(webProc);
  }

  console.log("Waiting for servers...");
  await waitForServer("http://localhost:4000/api/health/ready");
  await waitForServer("http://localhost:5173");

  console.log("Recording happy path sequence...");
  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 1200, height: 750 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });

  const page = await context.newPage();
  const frames: Buffer[] = [];

  const captureFrame = async (delayMs = 1000) => {
    const raw = await page.screenshot();
    const resized = await sharp(raw)
      .resize(800, 500, { fit: "cover" })
      .ensureAlpha()
      .raw()
      .toBuffer();
    frames.push(resized);
    if (delayMs > 0) {
      await page.waitForTimeout(delayMs);
    }
  };

  try {
    // 1. Login
    await page.goto("http://localhost:5173/login", { waitUntil: "networkidle" });
    await captureFrame(500);

    // 2. Click Demo login
    await page.click("[data-testid='demo-login-button']");
    await page.waitForSelector("[data-testid='dashboard-container']", { timeout: 15000 });
    await captureFrame(1000);

    // 3. Submit video
    await page.goto("http://localhost:5173/submit", { waitUntil: "networkidle" });
    await page.fill("[data-testid='youtube-url-input']", "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    await page.check("[data-testid='ownership-checkbox']");
    await captureFrame(800);

    // 4. Pipeline Tracker
    await page.goto(
      "http://localhost:5173/videos/b9704e66-8a2e-4826-9df7-b3da54d78e8a/tracker",
      { waitUntil: "networkidle" }
    );
    await captureFrame(1000);

    // 5. Candidates
    await page.goto(
      "http://localhost:5173/videos/b9704e66-8a2e-4826-9df7-b3da54d78e8a/candidates",
      { waitUntil: "networkidle" }
    );
    await captureFrame(1000);

    // 6. Editor
    await page.goto(
      "http://localhost:5173/shorts/33333333-3333-3333-3333-333333333333/edit",
      { waitUntil: "networkidle" }
    );
    await page.waitForSelector("[data-testid='short-player']");
    await captureFrame(1200);

    // 7. Publish dialog
    await page.click("[data-testid='publish-youtube-btn']");
    await page.waitForSelector("div[role='dialog']", { timeout: 5000 });
    await captureFrame(1000);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    console.log(`Encoding animated demo GIF from ${frames.length} captured keyframes...`);

    const encoder = new GIFEncoder(800, 500, "octree", true);
    const gifPath = path.join(DOCS_IMAGES_DIR, "demo.gif");
    const writeStream = fs.createWriteStream(gifPath);

    encoder.createReadStream().pipe(writeStream);
    encoder.start();
    encoder.setRepeat(0); // 0 for repeat, -1 for no-repeat
    encoder.setDelay(1400); // 1.4 seconds per step
    encoder.setQuality(10); // image quality, 10 is default

    for (const frame of frames) {
      encoder.addFrame(frame);
    }

    encoder.finish();

    await new Promise((resolve) => writeStream.on("finish", resolve));
    const sizeMb = (fs.statSync(gifPath).size / (1024 * 1024)).toFixed(2);
    console.log(`✨ Created docs/images/demo.gif (${sizeMb} MB) successfully!`);
  } finally {
    await browser.close();
    for (const cp of childProcesses) {
      if (cp.pid) {
        if (process.platform === "win32") {
          spawn("taskkill", ["/pid", cp.pid.toString(), "/f", "/t"]);
        } else {
          cp.kill("SIGTERM");
        }
      }
    }
  }
}

main().catch((err) => {
  console.error("Demo GIF generation failed:", err);
  process.exit(1);
});
