ALTER TABLE "Staff" ADD COLUMN "clerkUserId" VARCHAR(255);

CREATE UNIQUE INDEX "Staff_clerkUserId_key" ON "Staff"("clerkUserId");
