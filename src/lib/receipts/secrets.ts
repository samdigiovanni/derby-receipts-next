import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { ReceiptsApiError } from "@/lib/receipts/auth";

function resolveSecretsKey() {
  const raw = process.env.RECEIPTS_SECRETS_KEY?.trim();

  if (!raw) {
    if (process.env.NODE_ENV === "development") {
      const seed =
        process.env.AUTH_SECRET?.trim() || "derby-receipts-local-dev-secrets-key";

      return createHash("sha256").update(seed).digest();
    }

    throw new ReceiptsApiError(
      500,
      "RECEIPTS_SECRETS_KEY must be configured to store provider credentials",
    );
  }

  const asHex = Buffer.from(raw, "hex");

  if (asHex.length === 32 && /^[0-9a-fA-F]+$/.test(raw)) {
    return asHex;
  }

  const asBase64 = Buffer.from(raw, "base64");

  if (asBase64.length === 32) {
    return asBase64;
  }

  const asUtf8 = Buffer.from(raw, "utf8");

  if (asUtf8.length === 32) {
    return asUtf8;
  }

  throw new ReceiptsApiError(
    500,
    "RECEIPTS_SECRETS_KEY must resolve to 32 bytes (hex, base64, or raw)",
  );
}

export function encryptSecret(plaintext: string | null | undefined) {
  if (!plaintext?.trim()) {
    return null;
  }

  const key = resolveSecretsKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext.trim(), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return `${iv.toString("base64")}.${encrypted.toString("base64")}.${tag.toString("base64")}`;
}

export function decryptSecret(ciphertext: string | null | undefined) {
  if (!ciphertext) {
    return null;
  }

  const [ivPart, encryptedPart, tagPart] = ciphertext.split(".");

  if (!ivPart || !encryptedPart || !tagPart) {
    throw new ReceiptsApiError(500, "Stored provider credential is malformed");
  }

  const key = resolveSecretsKey();
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivPart, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagPart, "base64"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedPart, "base64")),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}
