import { test, expect } from "@playwright/test";
test("music cycles through every recording, respects pause and skips broken files", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const Native = window.Audio;
    window.Audio = class extends Native {
      constructor(src?: string) {
        super(src);
        (window as any).song = this;
      }
    } as typeof Audio;
  });
  await page.goto(process.env.URL || "http://localhost:3102");
  await page.getByTitle("Настройки").click();
  const peaks = () =>
    page
      .locator(".equalizer i")
      .evaluateAll((bars) =>
        Math.max(
          ...bars.map(
            (el) => parseFloat((el as HTMLElement).style.height) || 0,
          ),
        ),
      );
  await expect.poll(peaks, { timeout: 10000 }).toBeGreaterThan(12);
  await page.screenshot({ path: "test-results/player.jpg" });
  const selector = page.getByLabel("Выбор музыки");
  const playing = () =>
    page.evaluate(() => {
      const a = (window as any).song;
      return a && !a.paused && a.currentTime > 0 && Number.isFinite(a.duration)
        ? new URL(a.src).pathname
        : "";
    });
  const files = new Set<string>();
  for (let i = 0; i < 27; i++) {
    const n = await selector.inputValue();
    const url = n === "12" ? "/winter.mp3" : "/music/" + n + ".mp3";
    if (!i) expect(n).not.toBe("12");
    await expect.poll(playing, { timeout: 12000 }).toBe(url);
    files.add(url);
    if (i < 26)
      await page.evaluate(() => {
        const a = (window as any).song;
        a.currentTime = a.duration - 0.1;
      });
    if (i < 26) await expect.poll(() => selector.inputValue()).not.toBe(n);
  }
  expect(files.size).toBe(27);
  await selector.selectOption("2");
  await expect.poll(playing).toBe("/music/2.mp3");
  await page.getByText("Пауза", { exact: true }).click();
  await expect.poll(peaks).toBeLessThan(10);
  await page.getByText("Вернуться", { exact: true }).click();
  await page.getByText("Против бота", { exact: true }).click();
  expect(await page.evaluate(() => (window as any).song.paused)).toBeTruthy();
  await page.getByLabel("Следующий трек").click();
  await expect.poll(playing).not.toBe("");
  await page.getByTitle("Настройки").click();
  await page.getByLabel("Предыдущий трек").click();
  await expect.poll(playing).toBe("/music/2.mp3");
  await page.route("**/music/4.mp3", (r) => r.abort());
  await selector.selectOption("4");
  await expect.poll(() => selector.inputValue()).not.toBe("4");
  await expect.poll(playing).not.toBe("");
});
