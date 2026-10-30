import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database with idempotent dev data...");

  // 1. Create demo user
  const demoEmail = "demo@example.com";
  const passwordHash = await bcrypt.hash("Password123!", 10);

  const user = await prisma.user.upsert({
    where: { email: demoEmail },
    create: {
      email: demoEmail,
      passwordHash,
    },
    update: {
      passwordHash,
    },
  });
  console.log(`Demo user ready: ${user.email} (${user.id})`);

  // 2. Upsert Connected YouTube Account for Demo User
  await prisma.youTubeAccount.upsert({
    where: {
      userId_channelId: {
        userId: user.id,
        channelId: "UC_DEMO_CHANNEL_12345",
      },
    },
    create: {
      userId: user.id,
      channelId: "UC_DEMO_CHANNEL_12345",
      channelTitle: "AI Creator Studio (Demo)",
      encryptedAccessToken: "demo_encrypted_access_token_xyz",
      encryptedRefreshToken: "demo_encrypted_refresh_token_xyz",
      scopes: ["https://www.googleapis.com/auth/youtube.upload"],
      isConnected: true,
      needsReauth: false,
    },
    update: {
      isConnected: true,
      needsReauth: false,
    },
  });

  // 3. Upsert a Fully Processed Source Video
  const videoId = "dQw4w9WgXcQ";
  const sourceVideo = await prisma.sourceVideo.upsert({
    where: {
      youtubeVideoId_userId: {
        youtubeVideoId: videoId,
        userId: user.id,
      },
    },
    create: {
      userId: user.id,
      youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
      youtubeVideoId: videoId,
      title: "Mastering Consistency & Viral Storytelling",
      duration: 212.0,
      width: 1920,
      height: 1080,
      ownershipConfirmed: true,
      status: "READY_FOR_REVIEW",
      storagePath: "./storage/source/dQw4w9WgXcQ.mp4",
      audioStoragePath: "./storage/source/dQw4w9WgXcQ.wav",
    },
    update: {
      title: "Mastering Consistency & Viral Storytelling",
      status: "READY_FOR_REVIEW",
    },
  });

  // 4. Processing Jobs
  await prisma.processingJob.upsert({
    where: { id: "00000000-0000-0000-0000-000000000001" },
    create: {
      id: "00000000-0000-0000-0000-000000000001",
      sourceVideoId: sourceVideo.id,
      status: "READY_FOR_REVIEW",
      currentStage: "GENERATING_SUBTITLES",
      progress: 100,
    },
    update: {
      status: "READY_FOR_REVIEW",
      progress: 100,
    },
  });

  // 5. Transcript & Segments
  const transcript = await prisma.transcript.upsert({
    where: { sourceVideoId: sourceVideo.id },
    create: {
      sourceVideoId: sourceVideo.id,
      language: "en",
    },
    update: {},
  });

  const sampleSegments = [
    {
      orderIndex: 0,
      startTime: 0.0,
      endTime: 5.5,
      text: "If you want to grow a massive audience, focus on the first three seconds.",
      words: [
        { word: "If", start: 0.0, end: 0.3 },
        { word: "you", start: 0.3, end: 0.5 },
        { word: "want", start: 0.5, end: 0.8 },
        { word: "to", start: 0.8, end: 0.9 },
        { word: "grow", start: 0.9, end: 1.3 },
        { word: "a", start: 1.3, end: 1.4 },
        { word: "massive", start: 1.4, end: 1.9 },
        { word: "audience,", start: 1.9, end: 2.5 },
        { word: "focus", start: 2.7, end: 3.2 },
        { word: "on", start: 3.2, end: 3.4 },
        { word: "the", start: 3.4, end: 3.6 },
        { word: "first", start: 3.6, end: 4.1 },
        { word: "three", start: 4.1, end: 4.6 },
        { word: "seconds.", start: 4.6, end: 5.5 },
      ],
    },
    {
      orderIndex: 1,
      startTime: 5.5,
      endTime: 12.0,
      text: "Nobody cares about your background until they know what problem you solve for them.",
      words: [
        { word: "Nobody", start: 5.5, end: 6.0 },
        { word: "cares", start: 6.0, end: 6.5 },
        { word: "about", start: 6.5, end: 6.8 },
        { word: "your", start: 6.8, end: 7.1 },
        { word: "background", start: 7.1, end: 7.8 },
        { word: "until", start: 7.8, end: 8.2 },
        { word: "they", start: 8.2, end: 8.4 },
        { word: "know", start: 8.4, end: 8.7 },
        { word: "what", start: 8.7, end: 8.9 },
        { word: "problem", start: 8.9, end: 9.4 },
        { word: "you", start: 9.4, end: 9.6 },
        { word: "solve", start: 9.6, end: 10.1 },
        { word: "for", start: 10.1, end: 10.3 },
        { word: "them.", start: 10.3, end: 11.2 },
      ],
    },
    {
      orderIndex: 2,
      startTime: 12.0,
      endTime: 22.5,
      text: "The hook sets the promise, the story delivers the payload, and the payoff cements the follow.",
    },
  ];

  for (const seg of sampleSegments) {
    const existing = await prisma.transcriptSegment.findFirst({
      where: { transcriptId: transcript.id, orderIndex: seg.orderIndex },
    });
    if (!existing) {
      await prisma.transcriptSegment.create({
        data: {
          transcriptId: transcript.id,
          orderIndex: seg.orderIndex,
          startTime: seg.startTime,
          endTime: seg.endTime,
          text: seg.text,
          words: seg.words ?? null,
        },
      });
    }
  }

  // 6. Clip Candidates with complete 9-metric breakdown
  const candidate1 = await prisma.clipCandidate.upsert({
    where: { id: "11111111-1111-1111-1111-111111111111" },
    create: {
      id: "11111111-1111-1111-1111-111111111111",
      sourceVideoId: sourceVideo.id,
      startTime: 0.0,
      endTime: 22.5,
      startMs: 0,
      endMs: 22500,
      durationMs: 22500,
      hookText: "If you want to grow a massive audience, focus on the first three seconds.",
      topicSummary: "Audience growth fundamentals and the 3-second rule",
      selectionReason: "High psychological hook resolving cleanly with actionable payoff",
      startBoundary: "SENTENCE",
      endBoundary: "SENTENCE",
      completenessScore: 0.95,
      predictedRetention: 0.92,
      transcriptText:
        "If you want to grow a massive audience, focus on the first three seconds. Nobody cares about your background until they know what problem you solve for them.",
      reasoning: "High psychological curiosity hook, immediate actionable advice, strong retention.",
      hookStrength: 9.8,
      retentionPotential: 9.4,
      standaloneContext: 9.1,
      informationDensity: 8.9,
      curiositySurprise: 8.7,
      emotionalImpact: 8.0,
      entertainmentValue: 8.5,
      clarity: 9.6,
      completeness: 9.2,
      overallScore: 9.3,
      rank: 1,
      selected: true,
    },
    update: {
      hookStrength: 9.8,
      retentionPotential: 9.4,
      overallScore: 9.3,
      startMs: 0,
      endMs: 22500,
      durationMs: 22500,
    },
  });

  await prisma.clipCandidate.upsert({
    where: { id: "22222222-2222-2222-2222-222222222222" },
    create: {
      id: "22222222-2222-2222-2222-222222222222",
      sourceVideoId: sourceVideo.id,
      startTime: 5.5,
      endTime: 22.5,
      startMs: 5500,
      endMs: 22500,
      durationMs: 17000,
      hookText: "Nobody cares about your background until they know what problem you solve.",
      topicSummary: "Viewer psychology and delivery of payload",
      selectionReason: "Direct counter-intuitive statement that stops viewers from scrolling",
      startBoundary: "SENTENCE",
      endBoundary: "SENTENCE",
      completenessScore: 0.88,
      predictedRetention: 0.86,
      transcriptText:
        "Nobody cares about your background until they know what problem you solve for them. The hook sets the promise, the story delivers the payload.",
      reasoning: "Direct counter-intuitive statement that stops viewers from scrolling.",
      hookStrength: 8.9,
      retentionPotential: 8.6,
      standaloneContext: 8.5,
      informationDensity: 8.8,
      curiositySurprise: 8.2,
      emotionalImpact: 7.9,
      entertainmentValue: 8.1,
      clarity: 9.0,
      completeness: 8.7,
      overallScore: 8.6,
      rank: 2,
      selected: false,
    },
    update: {},
  });

  // 7. Seed Generated Short
  const short1 = await prisma.generatedShort.upsert({
    where: { id: "33333333-3333-3333-3333-333333333333" },
    create: {
      id: "33333333-3333-3333-3333-333333333333",
      sourceVideoId: sourceVideo.id,
      clipCandidateId: candidate1.id,
      title: "The 3-Second Rule That Gets Millions of Views #Shorts",
      description: "Why the first 3 seconds define your audience growth. #contentcreator #growth #shorts",
      hashtags: ["#Shorts", "#growth", "#storytelling", "#viral"],
      startTime: 0.0,
      endTime: 22.5,
      durationMs: 22500,
      transition: "FADE",
      trimSilence: false,
      status: "READY",
      storagePath: "./storage/shorts/demo-short-1.mp4",
      thumbnailPath: "./storage/shorts/demo-short-1-thumb.jpg",
    },
    update: {
      status: "READY",
      durationMs: 22500,
    },
  });

  // Subtitle Track for Short
  await prisma.subtitleTrack.upsert({
    where: { generatedShortId: short1.id },
    create: {
      generatedShortId: short1.id,
      preset: "karaoke-neon",
      animation: "KARAOKE_SWEEP",
      chunkCount: 2,
      chunks: [
        {
          index: 0,
          startMs: 0,
          endMs: 3500,
          lines: ["GROW A MASSIVE AUDIENCE"],
          words: [
            { text: "GROW", startMs: 0, endMs: 800, emphasis: true },
            { text: "A", startMs: 850, endMs: 1100, emphasis: false },
            { text: "MASSIVE", startMs: 1150, endMs: 2200, emphasis: true },
            { text: "AUDIENCE", startMs: 2250, endMs: 3500, emphasis: false },
          ],
        },
      ],
      emphasisWords: ["GROW", "MASSIVE"],
      styleConfig: {
        fontFamily: "Montserrat-Black",
        fontSize: 42,
        primaryColor: "&H00FFFFFF",
        highlightColor: "&H0000E5FF",
        outlineColor: "&H00000000",
        outlineWidth: 4,
        backColor: "&H80000000",
        position: "bottom",
        alignment: 2,
        marginV: 240,
        marginH: 60,
        maxLines: 2,
        maxCharsPerLine: 20,
        karaokeEffect: true,
      },
      srtPath: "./storage/subtitles/demo-short-1.srt",
      assPath: "./storage/subtitles/demo-short-1.ass",
    },
    update: {},
  });

  console.log("Database seed completed successfully with rich demo data.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
