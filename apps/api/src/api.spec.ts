import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import { prisma } from "@youtube-short/shared";

describe("API Integration & Security Tests", () => {
  const app = createApp();

  it("should never expose passwordHash in auth responses", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "demo@example.com", password: "Password123!" });

    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe("demo@example.com");
    // Explicitly assert security: secrets must NEVER be present
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });

  it("should return 401 for protected endpoints when unauthenticated", async () => {
    const res = await request(app).get("/api/source-videos");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("should enforce ownership isolation: foreign resources return 404, never 403", async () => {
    // 1. Create User B
    const userBEmail = `userB_${Date.now()}@example.com`;
    const userB = await prisma.user.create({
      data: {
        email: userBEmail,
        passwordHash: "hash123",
      },
    });

    // 2. User A logs in using agent
    const agentA = request.agent(app);
    await agentA
      .post("/api/auth/login")
      .send({ email: "demo@example.com", password: "Password123!" });

    // 3. User B creates a private video
    const videoB = await prisma.sourceVideo.create({
      data: {
        userId: userB.id,
        youtubeUrl: `https://www.youtube.com/watch?v=b_${Date.now()}`,
        youtubeVideoId: `vid_${Date.now().toString().slice(-11)}`,
        title: "Private Video B",
        ownershipConfirmed: true,
      },
    });

    // 4. User A attempts to read User B's video -> MUST return 404 (prevent resource enumeration)
    const accessRes = await agentA.get(`/api/source-videos/${videoB.id}`);

    expect(accessRes.status).toBe(404);
    expect(accessRes.body.error.code).toBe("NOT_FOUND");
  });

  it("should support HTTP 206 Partial Content Range streaming", async () => {
    // Login as demo user using agent
    const agent = request.agent(app);
    await agent
      .post("/api/auth/login")
      .send({ email: "demo@example.com", password: "Password123!" });

    // Find demo short and ensure storagePath is set to real file
    const demoShort = await prisma.generatedShort.findFirst({
      where: { sourceVideo: { user: { email: "demo@example.com" } } },
    });

    expect(demoShort).toBeDefined();

    if (demoShort) {
      await prisma.generatedShort.update({
        where: { id: demoShort.id },
        data: { storagePath: "./storage/shorts/demo-short-1.mp4" },
      });

      const rangeRes = await agent
        .get(`/api/media/shorts/${demoShort.id}/preview`)
        .set("Range", "bytes=0-100");

      expect(rangeRes.status).toBe(206);
      expect(rangeRes.headers["accept-ranges"]).toBe("bytes");
      expect(rangeRes.headers["content-range"]).toMatch(/^bytes 0-100\/\d+$/);
    }
  });

  it("should return ready status on /api/health/ready", async () => {
    const res = await request(app).get("/api/health/ready");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ready");
    expect(res.body.services.database).toBe("connected");
    expect(res.body.services.redis).toBe("connected");
  });

  it("should return live status on /api/health/live without session errors", async () => {
    const res = await request(app).get("/api/health/live");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("alive");
  });
});
