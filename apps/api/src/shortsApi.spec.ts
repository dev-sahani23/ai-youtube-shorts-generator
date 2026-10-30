import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { createApp } from "./app.js";
import { prisma, SubtitleAnimation, ShortTransition, clipConfig } from "@youtube-short/shared";

describe("Shorts API Supertest Tests", () => {
  const app = createApp();
  let agent: ReturnType<typeof request.agent>;
  let userAId: string;
  let userBId: string;
  let shortId: string;
  let foreignShortId: string;

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("Password123!", 10);
    const timestamp = Date.now();

    // 1. Create dedicated user A and authenticate
    const userAEmail = `shorts_userA_${timestamp}@example.com`;
    const userA = await prisma.user.create({
      data: {
        email: userAEmail,
        passwordHash,
      },
    });
    userAId = userA.id;

    agent = request.agent(app);
    const loginRes = await agent
      .post("/api/auth/login")
      .send({ email: userAEmail, password: "Password123!" });
    expect(loginRes.status).toBe(200);

    // 2. Create source video, transcript, and segments for User A
    const sourceVideoA = await prisma.sourceVideo.create({
      data: {
        userId: userA.id,
        youtubeUrl: `https://www.youtube.com/watch?v=a_${timestamp}`,
        youtubeVideoId: `a_${timestamp.toString().slice(-11)}`,
        title: "Adaptive Shorts Test Source Video",
        duration: 30.0,
        ownershipConfirmed: true,
      },
    });

    const transcriptA = await prisma.transcript.create({
      data: {
        sourceVideoId: sourceVideoA.id,
        language: "en",
      },
    });

    await prisma.transcriptSegment.createMany({
      data: [
        {
          transcriptId: transcriptA.id,
          orderIndex: 0,
          startTime: 0.0,
          endTime: 4.5,
          text: "Welcome to this incredible masterclass.",
          words: [
            { word: "Welcome", start: 0.0, end: 1.0 },
            { word: "to", start: 1.1, end: 1.5 },
            { word: "this", start: 1.6, end: 2.2 },
            { word: "incredible", start: 2.3, end: 3.5 },
            { word: "masterclass.", start: 3.6, end: 4.5 },
          ],
        },
        {
          transcriptId: transcriptA.id,
          orderIndex: 1,
          startTime: 4.8,
          endTime: 9.5,
          text: "We are covering the top 5 secrets today.",
          words: [
            { word: "We", start: 4.8, end: 5.2 },
            { word: "are", start: 5.3, end: 5.7 },
            { word: "covering", start: 5.8, end: 6.8 },
            { word: "the", start: 6.9, end: 7.2 },
            { word: "top", start: 7.3, end: 7.8 },
            { word: "5", start: 7.9, end: 8.3 },
            { word: "secrets", start: 8.4, end: 9.0 },
            { word: "today.", start: 9.1, end: 9.5 },
          ],
        },
        {
          transcriptId: transcriptA.id,
          orderIndex: 2,
          startTime: 9.8,
          endTime: 15.5,
          text: "Secret number one will change how you code forever.",
          words: [
            { word: "Secret", start: 9.8, end: 10.5 },
            { word: "number", start: 10.6, end: 11.2 },
            { word: "one", start: 11.3, end: 11.8 },
            { word: "will", start: 11.9, end: 12.3 },
            { word: "change", start: 12.4, end: 13.0 },
            { word: "how", start: 13.1, end: 13.5 },
            { word: "you", start: 13.6, end: 14.0 },
            { word: "code", start: 14.1, end: 14.7 },
            { word: "forever.", start: 14.8, end: 15.5 },
          ],
        },
      ],
    });

    // 3. Create Short with SubtitleTrack for User A
    const shortA = await prisma.generatedShort.create({
      data: {
        sourceVideoId: sourceVideoA.id,
        title: "Test Adaptive Short A",
        description: "Test description for Short A",
        startTime: 0.0,
        endTime: 15.0,
        durationMs: 15000,
        status: "DRAFT",
        subtitleTrack: {
          create: {
            preset: "clean",
            animation: SubtitleAnimation.NONE,
            chunkCount: 1,
            chunks: [
              {
                index: 0,
                startMs: 0,
                endMs: 3000,
                lines: ["Welcome to testing"],
                words: [{ text: "Welcome", startMs: 0, endMs: 1000, emphasis: false }],
              },
            ],
            styleConfig: {
              preset: "clean",
              fontFamily: "Inter",
              fontSizePx: 72,
              primaryColor: "&H00FFFFFF",
              highlightColor: "&H0000FFFF",
              outlineColor: "&H00000000",
              outlineWidth: 3,
              shadow: 1,
              alignment: 2,
              marginV: 280,
              uppercase: false,
              animation: SubtitleAnimation.NONE,
              animationInMs: 150,
              animationOutMs: 150,
              maxWordsPerChunk: 4,
              maxCharsPerLine: 18,
            },
          },
        },
      },
    });
    shortId = shortA.id;

    // 4. Create User B and foreign short for ownership isolation
    const userBEmail = `shorts_userB_${timestamp}@example.com`;
    const userB = await prisma.user.create({
      data: {
        email: userBEmail,
        passwordHash,
      },
    });
    userBId = userB.id;

    const foreignVideo = await prisma.sourceVideo.create({
      data: {
        userId: userB.id,
        youtubeUrl: `https://www.youtube.com/watch?v=b_${timestamp}`,
        youtubeVideoId: `b_${timestamp.toString().slice(-11)}`,
        title: "Foreign Video",
        ownershipConfirmed: true,
      },
    });

    const foreignShort = await prisma.generatedShort.create({
      data: {
        sourceVideoId: foreignVideo.id,
        title: "Foreign Short",
        description: "Foreign Short Description",
        startTime: 0,
        endTime: 15,
        durationMs: 15000,
        status: "DRAFT",
      },
    });
    foreignShortId = foreignShort.id;
  });

  afterAll(async () => {
    if (userAId) {
      await prisma.user.delete({ where: { id: userAId } }).catch(() => {});
    }
    if (userBId) {
      await prisma.user.delete({ where: { id: userBId } }).catch(() => {});
    }
  });

  describe("PATCH /api/shorts/:id - Bounds Validation & Guardrails", () => {
    it("should reject when endMs <= startMs with 400 ValidationError", async () => {
      const res = await agent
        .patch(`/api/shorts/${shortId}`)
        .send({ startMs: 20000, endMs: 10000 });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("must be greater than startMs");
    });

    it("should reject when duration is below MIN_SHORT_MS with 400 ValidationError", async () => {
      const res = await agent
        .patch(`/api/shorts/${shortId}`)
        .send({ startMs: 10000, endMs: 15000 }); // 5000ms < 12000ms

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("too short");
      expect(res.body.error.message).toContain(`${clipConfig.MIN_SHORT_MS / 1000}s`);
    });

    it("should reject when duration exceeds MAX_SHORT_MS with 400 ValidationError", async () => {
      const res = await agent
        .patch(`/api/shorts/${shortId}`)
        .send({ startMs: 0, endMs: clipConfig.MAX_SHORT_MS + 10000 });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("too long");
    });

    it("should accept valid duration within guardrails and mark needsRerender", async () => {
      const res = await agent.patch(`/api/shorts/${shortId}`).send({
        startMs: 0,
        endMs: 15000, // 15s is within 12s - 60s
        transition: ShortTransition.ZOOM_PUNCH,
        trimSilence: true,
        hookOverlayText: "NEW HOOK TEXT!",
      });

      if (res.status !== 200) {
        console.error("suggest-bounds response:", res.status, res.body);
      }
      expect(res.status).toBe(200);
      expect(res.body.short.durationMs).toBe(15000);
      expect(res.body.short.transition).toBe(ShortTransition.ZOOM_PUNCH);
      expect(res.body.short.trimSilence).toBe(true);
      expect(res.body.short.hookOverlayText).toBe("NEW HOOK TEXT!");
      expect(res.body.short.needsRerender).toBe(true);
    });
  });

  describe("GET & PUT /api/shorts/:id/subtitles", () => {
    it("GET /api/shorts/:id/subtitles should return subtitle track and chunks", async () => {
      const res = await agent.get(`/api/shorts/${shortId}/subtitles`);
      if (res.status !== 200) {
        console.error("suggest-bounds response:", res.status, res.body);
      }
      expect(res.status).toBe(200);
      expect(res.body.preset).toBeDefined();
      expect(res.body.animation).toBeDefined();
      expect(res.body.style).toBeDefined();
      expect(Array.isArray(res.body.chunks)).toBe(true);
    });

    it("PUT /api/shorts/:id/subtitles should update style and regenerate without re-transcription", async () => {
      const updatePayload = {
        fontFamily: "Poppins",
        fontSizePx: 72,
        primaryColor: "&H0000FFFF",
        highlightColor: "&H00FFFFFF",
        outlineColor: "&H00000000",
        outlineWidth: 4,
        shadow: 2,
        alignment: 2,
        marginV: 280,
        uppercase: true,
        animation: SubtitleAnimation.KARAOKE_SWEEP,
        animationInMs: 150,
        animationOutMs: 150,
        maxWordsPerChunk: 3,
        maxCharsPerLine: 16,
        preset: "karaoke-neon",
      };

      const res = await agent
        .put(`/api/shorts/${shortId}/subtitles`)
        .send(updatePayload);

      if (res.status !== 200) {
        console.error("suggest-bounds response:", res.status, res.body);
      }
      expect(res.status).toBe(200);
      expect(res.body.message).toContain("successfully");
      expect(res.body.subtitleTrack.preset).toBe("karaoke-neon");
      expect(res.body.subtitleTrack.animation).toBe(SubtitleAnimation.KARAOKE_SWEEP);
      expect(res.body.subtitleTrack.chunkCount).toBeGreaterThanOrEqual(1);

      // Verify that needsRerender is set to true on the short
      const updatedShort = await prisma.generatedShort.findUnique({
        where: { id: shortId },
        select: { needsRerender: true },
      });
      expect(updatedShort?.needsRerender).toBe(true);
    });
  });

  describe("POST /api/shorts/:id/suggest-bounds", () => {
    it("should reject invalid range where endMs <= startMs", async () => {
      const res = await agent
        .post(`/api/shorts/${shortId}/suggest-bounds`)
        .send({ startMs: 5000, endMs: 2000 });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("endMs must be greater than startMs");
    });

    it("should suggest snapped sentence boundaries and lead-in/tail-out", async () => {
      const res = await agent
        .post(`/api/shorts/${shortId}/suggest-bounds`)
        .send({ startMs: 200, endMs: 14800 });

      expect(res.status).toBe(200);
      expect(res.body.startMs).toBeDefined();
      expect(res.body.endMs).toBeDefined();
      expect(res.body.endMs).toBeGreaterThan(res.body.startMs);
      expect(res.body.startBoundary).toBeDefined();
      expect(res.body.endBoundary).toBeDefined();
      expect(res.body.reason).toContain("Snapped to complete sentence boundaries");
    });
  });

  describe("Security & Ownership Isolation", () => {
    it("should return 401 when unauthenticated", async () => {
      const unauthRes = await request(app).get(`/api/shorts/${shortId}/subtitles`);
      expect(unauthRes.status).toBe(401);
    });

    it("should return 404 for foreign short to prevent resource enumeration", async () => {
      const foreignRes = await agent.get(`/api/shorts/${foreignShortId}`);
      expect(foreignRes.status).toBe(404);
      expect(foreignRes.body.error.code).toBe("NOT_FOUND");
    });
  });
});
