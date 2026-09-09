import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database with initial dev data...");

  // Create demo user
  const demoEmail = "demo@example.com";
  const existingUser = await prisma.user.findUnique({
    where: { email: demoEmail },
  });

  let user = existingUser;
  if (!user) {
    const passwordHash = await bcrypt.hash("Password123!", 10);
    user = await prisma.user.create({
      data: {
        email: demoEmail,
        passwordHash,
      },
    });
    console.log(`Created demo user: ${user.email} (id: ${user.id})`);
  } else {
    console.log(`Demo user already exists: ${user.email}`);
  }

  // Seed sample SourceVideo if none exists
  const existingVideo = await prisma.sourceVideo.findFirst({
    where: { userId: user.id },
  });

  if (!existingVideo) {
    const sourceVideo = await prisma.sourceVideo.create({
      data: {
        userId: user.id,
        youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        youtubeVideoId: "dQw4w9WgXcQ",
        title: "Sample Authorized Source Video",
        duration: 212.0,
        ownershipConfirmed: true,
        status: "READY_FOR_REVIEW",
        processingJobs: {
          create: {
            status: "READY_FOR_REVIEW",
            progress: 100,
            currentStage: "completed",
          },
        },
        transcript: {
          create: {
            language: "en",
            segments: {
              create: [
                {
                  orderIndex: 0,
                  startTime: 0.0,
                  endTime: 5.5,
                  text: "Never gonna give you up, never gonna let you down.",
                },
                {
                  orderIndex: 1,
                  startTime: 5.5,
                  endTime: 10.2,
                  text: "Never gonna run around and desert you.",
                },
              ],
            },
          },
        },
      },
    });

    // Create sample ClipCandidate and GeneratedShort
    const candidate = await prisma.clipCandidate.create({
      data: {
        sourceVideoId: sourceVideo.id,
        startTime: 0.0,
        endTime: 10.2,
        transcriptText: "Never gonna give you up, never gonna let you down. Never gonna run around and desert you.",
        reasoning: "Iconic recognizable hook with high retention value.",
        hookStrength: 9.5,
        retentionPotential: 9.2,
        standaloneContext: 8.8,
        overallScore: 9.2,
        selected: true,
        rank: 1,
      },
    });

    await prisma.generatedShort.create({
      data: {
        sourceVideoId: sourceVideo.id,
        clipCandidateId: candidate.id,
        title: "Unstoppable Motivation #Shorts",
        description: "The classic rules of commitment #motivation #commitment",
        hashtags: ["#Shorts", "#motivation", "#music"],
        startTime: 0.0,
        endTime: 10.2,
        status: "READY",
        subtitleTrack: {
          create: {
            styleConfig: {
              fontFamily: "Montserrat-Bold",
              fontSize: 38,
              position: "bottom",
              karaokeEffect: true,
            },
          },
        },
      },
    });
    console.log("Seeded sample SourceVideo, Transcript, Candidate, and Short");
  }

  console.log("Database seed completed successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
