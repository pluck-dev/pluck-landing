import "server-only";
import { existsSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Browser } from "puppeteer-core";

/**
 * Server PDF = the same /d/[token] page printed by headless Chromium, so the PDF and
 * the browser's Ctrl+P use one stylesheet (@page A4, margin boxes for "n / N").
 *
 * - Vercel (Linux, serverless): @sparticuz/chromium + puppeteer-core.
 * - Local dev (Windows/macOS): CHROME_PATH, else Playwright's downloaded Chromium,
 *   else an installed Chrome/Edge.
 */
async function launch(): Promise<Browser> {
  const puppeteer = (await import("puppeteer-core")).default;
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const chromium = (await import("@sparticuz/chromium")).default;
    return puppeteer.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
      defaultViewport: { width: 1240, height: 1754 },
    });
  }
  const executablePath = localChrome();
  if (!executablePath) {
    throw new Error("PDF 를 만들 Chromium 을 찾지 못했어요. CHROME_PATH 를 지정하거나 `npx playwright install chromium` 을 실행해 주세요.");
  }
  return puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
}

function localChrome() {
  if (process.env.CHROME_PATH && existsSync(/*turbopackIgnore: true*/ process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.platform === "win32" ? path.join(/*turbopackIgnore: true*/ process.env.LOCALAPPDATA ?? "", "ms-playwright") : null,
    process.platform === "darwin" ? path.join(/*turbopackIgnore: true*/ os.homedir(), "Library", "Caches", "ms-playwright") : null,
    path.join(/*turbopackIgnore: true*/ os.homedir(), ".cache", "ms-playwright"),
  ].filter(Boolean) as string[];
  for (const root of roots) {
    if (!existsSync(/*turbopackIgnore: true*/ root)) continue;
    const dirs = readdirSync(/*turbopackIgnore: true*/ root)
      .filter((d) => /^chromium-\d+$/.test(d))
      .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
    for (const dir of dirs) {
      for (const rel of [
        ["chrome-win64", "chrome.exe"],
        ["chrome-win", "chrome.exe"],
        ["chrome-linux64", "chrome"],
        ["chrome-linux", "chrome"],
        ["chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"],
        ["chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"],
      ]) {
        const candidate = path.join(/*turbopackIgnore: true*/ root, dir, ...rel);
        if (existsSync(/*turbopackIgnore: true*/ candidate)) return candidate;
      }
    }
  }
  for (const candidate of [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ]) {
    if (existsSync(/*turbopackIgnore: true*/ candidate)) return candidate;
  }
  return null;
}

export async function renderPdf(url: string): Promise<Buffer> {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "networkidle0", timeout: 30_000 });
    // Every glyph must come from Paperlogy, never a fallback box.
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const pdf = await page.pdf({
      format: "A4",
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: false,
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

export function pdfFileName(number: string | null, version: number, kind: "quote" | "contract") {
  const label = kind === "quote" ? "견적서" : "계약서";
  const base = `${label}_${number ?? "draft"}${version > 1 ? `_v${version}` : ""}`;
  return base.replace(/[^\p{L}\p{N}_-]/gu, "_");
}

export function pdfResponse(pdf: Buffer, fileName: string, inline: boolean) {
  const encoded = encodeURIComponent(`${fileName}.pdf`);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="document.pdf"; filename*=UTF-8''${encoded}`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
