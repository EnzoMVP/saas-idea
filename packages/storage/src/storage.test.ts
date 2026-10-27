import { GetBucketCorsCommand } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import {
  bucket,
  completeMultipartUpload,
  createMultipartUpload,
  deletePrefix,
  devCorsRules,
  ensureBucket,
  getObjectBytes,
  putObject,
  s3,
  signedGetUrl,
  signedUploadPartUrl,
} from "./index";

describe("CORS do bucket", () => {
  it("expõe ETag (multipart do Uppy) e normaliza as origens", () => {
    const [rule] = devCorsRules([
      "http://localhost:3000/",
      "http://localhost:3000",
      "http://localhost:3101",
    ]);
    expect(rule?.ExposeHeaders).toContain("ETag");
    expect(rule?.AllowedMethods).toEqual(
      expect.arrayContaining(["PUT", "POST", "GET", "DELETE"]),
    );
    expect(rule?.AllowedOrigins).toEqual([
      "http://localhost:3000",
      "http://localhost:3101",
    ]);
  });
});

// Requer o S3 local (pnpm infra:up).
describe("armazenamento S3", () => {
  it("grava, lê, assina URLs e apaga por prefixo", async () => {
    await ensureBucket();
    const cors = await s3().send(
      new GetBucketCorsCommand({ Bucket: bucket() }),
    );
    expect(cors.CORSRules?.[0]?.ExposeHeaders).toContain("ETag");
    const prefix = `test/${Date.now()}/`;
    await putObject(`${prefix}a.txt`, "olá", "text/plain");
    expect(
      new TextDecoder().decode(await getObjectBytes(`${prefix}a.txt`)),
    ).toBe("olá");

    const res = await fetch(await signedGetUrl(`${prefix}a.txt`));
    expect(await res.text()).toBe("olá");

    const key = `${prefix}big.bin`;
    const uploadId = await createMultipartUpload(
      key,
      "application/octet-stream",
    );
    const part = new Uint8Array(5 * 1024 * 1024).fill(7);
    const put = await fetch(await signedUploadPartUrl(key, uploadId, 1), {
      method: "PUT",
      body: part,
    });
    expect(put.ok).toBe(true);
    const etag = put.headers.get("etag");
    if (!etag)
      throw new Error("sem ETag (CORS expose-headers precisa incluir ETag)");
    await completeMultipartUpload(key, uploadId, [
      { PartNumber: 1, ETag: etag },
    ]);
    expect((await getObjectBytes(key)).length).toBe(part.length);

    expect(await deletePrefix(prefix)).toBe(2);
  });
});
