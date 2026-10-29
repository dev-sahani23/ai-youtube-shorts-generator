import { chromium } from "playwright";
import { spawn, type ChildProcess } from "child_process";
import fs from "fs";
import path from "path";
import sharp from "sharp";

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

async function optimizePng(filePath: string): Promise<void> {
  const tmpPath = `${filePath}.tmp.png`;
  const image = sharp(filePath);
  const metadata = await image.metadata();

  let pipeline = image;
  if (metadata.width && metadata.width > 1600) {
    pipeline = pipeline.resize({ width: 1600 });
  }

  await pipeline
    .png({
      compressionLevel: 9,
      palette: true,
      quality: 85,
    })
    .toFile(tmpPath);

  fs.renameSync(tmpPath, filePath);
  const sizeKb = Math.round(fs.statSync(filePath).size / 1024);
  console.log(`  ✓ Optimized ${path.basename(filePath)} (${sizeKb} KB)`);
}

async function main() {
  if (!fs.existsSync(DOCS_IMAGES_DIR)) {
    fs.mkdirSync(DOCS_IMAGES_DIR, { recursive: true });
  }

  const childProcesses: ChildProcess[] = [];

  // Check API server on 4000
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

  // Check Web server on 5173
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

  console.log("Waiting for servers to become ready...");
  await waitForServer("http://localhost:4000/api/health/ready");
  await waitForServer("http://localhost:5173");
  console.log("All servers ready. Launching browser...");

  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
  });

  const desktopContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
  });

  const page = await desktopContext.newPage();

  try {
    // 1. Login Page
    console.log("Capturing 01-login.png...");
    await page.goto("http://localhost:5173/login", { waitUntil: "networkidle" });
    await page.waitForSelector("[data-testid='email-input']");
    const loginImg = path.join(DOCS_IMAGES_DIR, "01-login.png");
    await page.screenshot({ path: loginImg });
    await optimizePng(loginImg);

    // Perform Login
    console.log("Signing in as demo user...");
    await page.click("[data-testid='demo-login-button']");
    await page.waitForSelector("[data-testid='dashboard-container']", { timeout: 15000 });
    await page.waitForTimeout(1000);

    // 2. Dashboard Page
    console.log("Capturing 02-dashboard.png...");
    const dashImg = path.join(DOCS_IMAGES_DIR, "02-dashboard.png");
    await page.screenshot({ path: dashImg });
    await optimizePng(dashImg);

    // 3. Submit Video Page
    console.log("Capturing 03-submit-video.png...");
    await page.goto("http://localhost:5173/submit", { waitUntil: "networkidle" });
    await page.waitForSelector("[data-testid='youtube-url-input']");
    await page.fill("[data-testid='youtube-url-input']", "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    await page.check("[data-testid='ownership-checkbox']");
    await page.waitForTimeout(500);
    const submitImg = path.join(DOCS_IMAGES_DIR, "03-submit-video.png");
    await page.screenshot({ path: submitImg });
    await optimizePng(submitImg);

    // 4. Pipeline Progress Tracker
    console.log("Capturing 04-pipeline-progress.png...");
    await page.goto(
      "http://localhost:5173/videos/b9704e66-8a2e-4826-9df7-b3da54d78e8a/tracker",
      { waitUntil: "networkidle" }
    );
    await page.waitForSelector("[data-testid='pipeline-stepper']");
    await page.waitForTimeout(800);
    const pipelineImg = path.join(DOCS_IMAGES_DIR, "04-pipeline-progress.png");
    await page.screenshot({ path: pipelineImg });
    await optimizePng(pipelineImg);

    // 5. Candidates Grid
    console.log("Capturing 05-candidates.png...");
    await page.goto(
      "http://localhost:5173/videos/b9704e66-8a2e-4826-9df7-b3da54d78e8a/candidates",
      { waitUntil: "networkidle" }
    );
    await page.waitForSelector("[data-testid='candidate-card']");
    await page.waitForTimeout(800);
    const candImg = path.join(DOCS_IMAGES_DIR, "05-candidates.png");
    await page.screenshot({ path: candImg });
    await optimizePng(candImg);

    // 6. Short Editor
    console.log("Capturing 06-short-editor.png...");
    await page.goto(
      "http://localhost:5173/shorts/33333333-3333-3333-3333-333333333333/edit",
      { waitUntil: "networkidle" }
    );
    await page.waitForSelector("[data-testid='short-player']");
    await page.waitForSelector("[data-testid='trim-timeline']");
    await page.waitForTimeout(1000);
    const editorImg = path.join(DOCS_IMAGES_DIR, "06-short-editor.png");
    await page.screenshot({ path: editorImg });
    await optimizePng(editorImg);

    // 7. Subtitle Styles Panel
    console.log("Capturing 07-subtitle-styles.png...");
    // The subtitle styling tab is already selected by default
    const stylesImg = path.join(DOCS_IMAGES_DIR, "07-subtitle-styles.png");
    await page.screenshot({ path: stylesImg });
    await optimizePng(stylesImg);

    // 8. Upload / Publish Modal
    console.log("Capturing 08-upload-publish.png...");
    await page.click("[data-testid='publish-youtube-btn']");
    await page.waitForSelector("div[role='dialog']", { timeout: 5000 });
    await page.waitForTimeout(500);
    const publishImg = path.join(DOCS_IMAGES_DIR, "08-upload-publish.png");
    await page.screenshot({ path: publishImg });
    await optimizePng(publishImg);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    // 9. Mobile Viewport (390 x 844)
    console.log("Capturing 09-mobile.png...");
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      colorScheme: "dark",
    });
    const mobilePage = await mobileContext.newPage();
    // Copy cookies for session
    const cookies = await desktopContext.cookies();
    await mobileContext.addCookies(cookies);
    await mobilePage.goto("http://localhost:5173/dashboard", { waitUntil: "networkidle" });
    await mobilePage.waitForSelector("[data-testid='dashboard-container']");
    await mobilePage.waitForTimeout(1000);
    const mobileImg = path.join(DOCS_IMAGES_DIR, "09-mobile.png");
    await mobilePage.screenshot({ path: mobileImg });
    await optimizePng(mobileImg);
    await mobileContext.close();

    console.log("✨ All 9 screenshots captured and optimized successfully!");
  } finally {
    await browser.close();
    // Clean up child processes if we started them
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
  console.error("Screenshot capture failed:", err);
  process.exit(1);
});
