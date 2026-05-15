-- CreateTable FileMetadata
CREATE TABLE "FileMetadata" (
    "id" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "duration" DOUBLE PRECISION,
    "codec" TEXT,
    "bitrate" INTEGER,
    "pageCount" INTEGER,
    "author" TEXT,
    "camera" TEXT,
    "extractedText" TEXT,
    "metadata" JSONB DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FileMetadata_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FileMetadata_fileId_key" ON "FileMetadata"("fileId");
ALTER TABLE "FileMetadata" ADD CONSTRAINT "FileMetadata_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "File"("id") ON DELETE CASCADE;

-- Add thumbnailPath and previewPath to File
ALTER TABLE "File" ADD COLUMN "thumbnailPath" TEXT;
ALTER TABLE "File" ADD COLUMN "previewPath" TEXT;

-- Add searchContent tsvector for OCR/document text
ALTER TABLE "FileMetadata" ADD COLUMN "searchContent" tsvector;
CREATE INDEX "FileMetadata_searchContent_idx" ON "FileMetadata" USING GIN ("searchContent");
