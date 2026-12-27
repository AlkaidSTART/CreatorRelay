// Prepare only the fresh profile owned by the Rust browser test.
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const profile = process.argv[2];
await mkdir(profile); // Fail if the path already exists.
const context = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.BRIDGE_BROWSER,
  headless: true,
  args: ["--headless=new"],
  ignoreDefaultArgs: ["--disable-extensions"],
});
try {
  const page = context.pages()[0];
  page.setDefaultTimeout(10000);
  await page.goto("edge://extensions/");
  const toggle = page.locator("#dev-switch:visible");
  if (!(await toggle.evaluate((element) => element.checked))) await toggle.click();
  await page.reload();
  if (!(await toggle.evaluate((element) => element.checked))) {
    throw new Error("Edge did not retain developer mode in the temporary profile");
  }
} finally {
  await context.close();
}
