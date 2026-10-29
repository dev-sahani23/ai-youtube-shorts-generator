import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function check() {
  const jobs = await prisma.processingJob.findMany({
    take: 5,
    orderBy: { updatedAt: "desc" },
  });
  console.log("LATEST JOBS:", JSON.stringify(jobs, null, 2));

  const videos = await prisma.sourceVideo.findMany({
    take: 5,
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      youtubeUrl: true,
      status: true,
      duration: true,
      storagePath: true,
      audioStoragePath: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  console.log("LATEST VIDEOS:", JSON.stringify(videos, null, 2));
}

check()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

