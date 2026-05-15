-- CreateTable StoredObject (content-addressable storage)
CREATE TABLE "StoredObject" (
    "id" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "size" BIGINT NOT NULL,
    "referenceCount" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoredObject_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StoredObject_sha256_key" ON "StoredObject"("sha256");
CREATE INDEX "StoredObject_storageKey_idx" ON "StoredObject"("storageKey");

-- Add storedObjectId to File for dedup reference
ALTER TABLE "File" ADD COLUMN "storedObjectId" TEXT;
ALTER TABLE "File" ADD CONSTRAINT "File_storedObjectId_fkey" FOREIGN KEY ("storedObjectId") REFERENCES "StoredObject"("id") ON DELETE SET NULL;
