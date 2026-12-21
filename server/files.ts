/**
 * Files guests attach to the survey ("File upload" questions). In AWS they go straight from the
 * browser to a private S3 bucket through a short-lived signed form, so the Lambda never handles
 * the file itself. Staff download them through a signed link that lasts five minutes.
 * Locally they are kept in memory by the dev server.
 */
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export type Upload = { url: string; fields: Record<string, string> };
export interface Files {
  createUpload(key: string, contentType: string, maxBytes: number): Promise<Upload>;
  downloadUrl(key: string, filename: string): Promise<string>;
  /** A link that shows an image in the page (not as a download), for survey photos HR uploaded. */
  viewUrl(key: string): Promise<string>;
}

export class S3Files implements Files {
  private s3 = new S3Client({});
  constructor(private bucket: string) {}
  async createUpload(key: string, contentType: string, maxBytes: number) {
    const post = await createPresignedPost(this.s3, {
      Bucket: this.bucket, Key: key, Expires: 600,
      Fields: { 'Content-Type': contentType },
      Conditions: [['content-length-range', 1, maxBytes], ['eq', '$Content-Type', contentType]],
    });
    return { url: post.url, fields: post.fields };
  }
  async downloadUrl(key: string, filename: string) {
    return getSignedUrl(this.s3, new GetObjectCommand({
      Bucket: this.bucket, Key: key,
      ResponseContentDisposition: `attachment; filename="${filename.replace(/["\\\r\n]/g, '_')}"`,
    }), { expiresIn: 300 });
  }
  async viewUrl(key: string) {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key, ResponseCacheControl: 'private, max-age=3600' }), { expiresIn: 3600 });
  }
}

/** Development: the dev server accepts the upload at /api/dev-upload and serves it at /api/dev-file. */
export class MemoryFiles implements Files {
  stored = new Map<string, { type: string; data: Buffer; max: number }>();
  pending = new Map<string, { type: string; max: number }>();
  async createUpload(key: string, contentType: string, maxBytes: number) {
    this.pending.set(key, { type: contentType, max: maxBytes });
    return { url: '/api/dev-upload', fields: { key, 'Content-Type': contentType } };
  }
  async downloadUrl(key: string) { return `/api/dev-file?key=${encodeURIComponent(key)}`; }
  async viewUrl(key: string) { return `/api/dev-file?key=${encodeURIComponent(key)}`; }
}
