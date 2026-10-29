import { prisma, NotFoundError, type SourceVideo, type GeneratedShort, type YouTubeAccount } from "@youtube-short/shared";

export async function assertSourceVideoOwnership(
  sourceVideoId: string,
  userId: string
): Promise<SourceVideo> {
  const video = await prisma.sourceVideo.findFirst({
    where: {
      id: sourceVideoId,
      userId,
      deletedAt: null,
    },
  });

  if (!video) {
    throw new NotFoundError("Source video not found");
  }

  return video;
}

export async function assertShortOwnership(
  shortId: string,
  userId: string
): Promise<GeneratedShort & { sourceVideo: SourceVideo }> {
  const short = await prisma.generatedShort.findFirst({
    where: {
      id: shortId,
      deletedAt: null,
      sourceVideo: {
        userId,
        deletedAt: null,
      },
    },
    include: {
      sourceVideo: true,
      subtitleTrack: true,
      clipCandidate: true,
    },
  });

  if (!short) {
    throw new NotFoundError("Short not found");
  }

  return short;
}

export async function assertYouTubeAccountOwnership(
  accountId: string,
  userId: string
): Promise<YouTubeAccount> {
  const account = await prisma.youTubeAccount.findFirst({
    where: {
      id: accountId,
      userId,
    },
  });

  if (!account) {
    throw new NotFoundError("YouTube account not found");
  }

  return account;
}
