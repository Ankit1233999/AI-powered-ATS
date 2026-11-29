import fs from "node:fs/promises";
import path from "node:path";
import jwt from "jsonwebtoken";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const UPLOADS_ROOT = path.resolve(process.cwd(), "uploads");
const isS3Configured = () =>
  Boolean(
    process.env.AWS_REGION &&
      process.env.AWS_S3_BUCKET &&
      process.env.AWS_S3_BUCKET !== "your-private-resume-bucket"
  );

const client = () => new S3Client({ region: process.env.AWS_REGION });

function resolveLocalPath(key) {
  const target = path.resolve(UPLOADS_ROOT, key);
  if (!target.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error("Invalid resume storage key.");
  }
  return target;
}

export async function storeResume({ key, body, contentType }) {
  if (isS3Configured()) {
    await client().send(
      new PutObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
        ServerSideEncryption: "AES256",
      })
    );
    return;
  }

  const filePath = resolveLocalPath(key);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, body);
}

export async function getResumeDownloadUrl(key, baseUrl = "") {
  if (isS3Configured()) {
    return getSignedUrl(
      client(),
      new GetObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET,
        Key: key,
        ResponseContentDisposition: "attachment",
      }),
      { expiresIn: 300 }
    );
  }

  const token = jwt.sign({ key, purpose: "resume-download" }, process.env.JWT_SECRET, {
    expiresIn: 300,
  });
  return `${baseUrl}/api/applications/download?token=${encodeURIComponent(token)}`;
}

export function verifyLocalResumeToken(token) {
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  if (payload?.purpose !== "resume-download" || !payload?.key) {
    throw new Error("Invalid download token.");
  }
  return resolveLocalPath(payload.key);
}
