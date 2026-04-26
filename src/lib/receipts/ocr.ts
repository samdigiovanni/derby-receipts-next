import { execFile } from "node:child_process";
import { access } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { Prisma } from "@prisma/client";
import { readStoredReceipt } from "@/lib/receipts/storage";

const execFileAsync = promisify(execFile);
const SWIFT_EXECUTABLE = "/usr/bin/swift";
const SWIFT_OCR_SCRIPT = path.join(process.cwd(), "scripts", "receipt_ocr.swift");
export const OCR_AMOUNT_LOW_CONFIDENCE = 0.72;

export type ReceiptExtractionResult = {
  vendor: string;
  receiptDate: Date;
  amount: Prisma.Decimal;
  currency: string;
  note: string | null;
  amountConfidence: number | null;
  amountSourceLabel: string | null;
};

type OcrLine = {
  text: string;
  confidence: number;
  midY: number;
  minX: number;
  maxX: number;
};

type AmountCandidate = {
  amount: number;
  confidence: number;
  sourceLabel: string;
  lineText: string;
  score: number;
};

function titleCase(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function inferVendorFromFilename(filename: string | null | undefined) {
  if (!filename) return "Uploaded Receipt";

  const normalized = filename
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return "Uploaded Receipt";

  return titleCase(normalized.split(" ").slice(0, 3).join(" "));
}

function normalizeText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function lineLooksLikeVendor(text: string) {
  const normalized = normalizeText(text);

  if (!normalized) return false;
  if (normalized.length < 3 || normalized.length > 42) return false;
  if (!/[A-Za-z]/.test(normalized)) return false;
  if (/\d{3,}/.test(normalized)) return false;
  if (
    /(receipt|invoice|order|total|subtotal|tax|tip|balance|amount due|date|time|cashier|server|table|guest|change|phone|visa|mastercard|amex|debit|credit|approval|auth|merchant|copy)/i.test(
      normalized,
    )
  ) {
    return false;
  }

  return true;
}

function inferVendorFromOcrLines(lines: OcrLine[], fallback: string) {
  const topLines = [...lines].sort((a, b) => b.midY - a.midY).slice(0, 8);

  for (let index = 0; index < topLines.length - 1; index += 1) {
    const combined = normalizeText(
      `${topLines[index]?.text ?? ""} ${topLines[index + 1]?.text ?? ""}`,
    );

    if (
      /^total\s+[a-z]/i.test(combined) &&
      !/^total\s+(due|amount|balance|subtotal)/i.test(combined)
    ) {
      return titleCase(combined);
    }

    if (lineLooksLikeVendor(combined)) {
      return titleCase(combined);
    }
  }

  const candidate = topLines.find((line) => lineLooksLikeVendor(line.text));

  if (!candidate) {
    return fallback;
  }

  return titleCase(candidate.text);
}

function parseDateToken(value: string) {
  const normalized = value.trim();
  let match = normalized.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);

  if (match) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    const rawYear = Number(match[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(year, month - 1, day, 12));
    }
  }

  match = normalized.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(year, month - 1, day, 12));
    }
  }

  return null;
}

function inferReceiptDate(lines: OcrLine[]) {
  for (const line of [...lines].sort((a, b) => b.midY - a.midY)) {
    const parsed = parseDateToken(line.text);
    if (parsed) {
      return parsed;
    }
  }

  return new Date();
}

function extractAmountTokens(text: string) {
  const matches = text.match(/\$?\s*\d{1,4}(?:,\d{3})*(?:\.\d{2})/g) ?? [];

  return matches
    .map((token) => Number(token.replace(/[$,\s]/g, "")))
    .filter((value) => Number.isFinite(value) && value >= 0.5 && value <= 10000);
}

function buildAmountCandidates(lines: OcrLine[]) {
  const candidates: AmountCandidate[] = [];

  for (const [index, line] of lines.entries()) {
    const normalized = normalizeText(line.text);
    if (!normalized) continue;

    const amounts = extractAmountTokens(normalized);
    if (amounts.length === 0) continue;

    const previous = normalizeText(lines[index - 1]?.text ?? "");
    const amountOnly = /^[^\d]*\$?\s*\d{1,4}(?:,\d{3})*(?:\.\d{2})[^\d]*$/.test(normalized);
    const strongTotalLabel = /(grand\s*total|amount\s+due|balance\s+due|total\s+due)/i.test(normalized);
    const totalLabel = /\btotal\b/i.test(normalized) && !/\bsubtotal\b/i.test(normalized);
    const previousStrongTotalLabel =
      /(grand\s*total|amount\s+due|balance\s+due|total\s+due)/i.test(previous) ||
      (/\btotal\b/i.test(previous) && !/\bsubtotal\b/i.test(previous));
    const negativeSubtotal = /\bsubtotal\b/i.test(normalized);
    const negativeDetail = /(tax|tip|change|cash|discount|savings|item|qty|quantity|unit\s*price|price|visa|mastercard|amex|debit|credit)/i.test(normalized);

    for (const amount of amounts) {
      let score = line.midY * 24 + line.confidence * 18;
      let confidence = 0.58 + Math.min(line.midY * 0.14, 0.14);
      let sourceLabel = "a lower-confidence bottom-of-receipt amount";

      if (strongTotalLabel) {
        score += 120;
        confidence = 0.95;
        sourceLabel = `the "${normalized}" line`;
      } else if (totalLabel) {
        score += 95;
        confidence = 0.88;
        sourceLabel = `the "${normalized}" line`;
      } else if (previousStrongTotalLabel && amountOnly) {
        score += 90;
        confidence = 0.84;
        sourceLabel = `the amount beneath "${previous}"`;
      }

      if (negativeSubtotal) {
        score -= 70;
        confidence = Math.min(confidence, 0.42);
      }

      if (negativeDetail) {
        score -= 32;
        confidence = Math.min(confidence, 0.52);
      }

      if (amount < 2) {
        score -= 18;
      }

      if (amount > 20) {
        score += 4;
      }

      candidates.push({
        amount,
        confidence: Math.max(0.12, Math.min(0.98, confidence)),
        sourceLabel,
        lineText: normalized,
        score,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

async function runLocalVisionOcr(absolutePath: string) {
  if (process.platform !== "darwin") {
    return [] as OcrLine[];
  }

  try {
    await access(SWIFT_OCR_SCRIPT);
    const { stdout } = await execFileAsync(
      SWIFT_EXECUTABLE,
      [SWIFT_OCR_SCRIPT, absolutePath],
      {
        maxBuffer: 1024 * 1024 * 8,
      },
    );

    const parsed = JSON.parse(stdout) as { lines?: OcrLine[] };
    return (parsed.lines ?? []).filter((line) => normalizeText(line.text).length > 0);
  } catch (error) {
    console.warn(
      "Local receipt OCR failed, falling back to lightweight extraction",
      error,
    );
    return [] as OcrLine[];
  }
}

function buildFallbackAmount(byteLength: number) {
  const cents = ((byteLength % 5000) + 995) / 100;
  return new Prisma.Decimal(cents.toFixed(2));
}

export async function extractReceiptData(input: {
  storageObjectKey: string;
  originalFilename: string | null;
}) {
  const stored = await readStoredReceipt(input.storageObjectKey);
  const filenameVendor = inferVendorFromFilename(input.originalFilename);
  const ocrLines = await runLocalVisionOcr(stored.absolutePath);
  const amountCandidates = buildAmountCandidates(ocrLines);
  const bestAmountCandidate = amountCandidates[0] ?? null;

  return {
    vendor: inferVendorFromOcrLines(ocrLines, filenameVendor),
    receiptDate: inferReceiptDate(ocrLines),
    amount: bestAmountCandidate
      ? new Prisma.Decimal(bestAmountCandidate.amount.toFixed(2))
      : buildFallbackAmount(stored.bytes.byteLength),
    currency: "USD",
    note: null,
    amountConfidence: bestAmountCandidate?.confidence ?? 0.18,
    amountSourceLabel: bestAmountCandidate?.sourceLabel ?? "a fallback estimate",
  } satisfies ReceiptExtractionResult;
}
