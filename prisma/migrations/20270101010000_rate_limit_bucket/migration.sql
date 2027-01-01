CREATE TABLE "RateLimitBucket" (
  "key" TEXT NOT NULL,
  "window" BIGINT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key", "window")
);
