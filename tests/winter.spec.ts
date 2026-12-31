import { test, expect } from "@playwright/test";
import { create, act } from "../src/match";
import { snow } from "../src/winter";
test("winter, frozen cards and wall", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const Native = window.Audio;
    window.Audio = class extends Native {
      constructor(src?: string) {
        super(src);
        if (src === "/city.mp3") (window as any).city = this;
      }
    };
  });
  await page.goto(process.env.URL!);
  let m = create({
    color: 0,
    minutes: 10,
    level: 2,
    wins: 3,
    disabled: [],
    frequency: 0,
    points: 0,
  });
  m.players[0].hand = [31, 4, 11, 32, 33];
  m.phase = "play";
  m = act(m, 0, { type: "card", index: 0 });
  for (let i = 0; i < 12; i++) snow(m.pos);
  await page.evaluate(
    (state) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state,
        side: 0,
        code: "",
        names: ["Мария", "Оракул"],
        online: [true, true],
      })),
    m,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота").click();
  await expect(page.locator(".reactor")).toBeVisible();
  await expect(page.locator(".tile.ice")).toHaveCount(20);
  const box = (await page.locator(".reactor").boundingBox())!;
  const board = (await page.locator(".board").boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(board.width / 4 + 0.5);
  expect(box.height).toBeLessThanOrEqual(board.height / 4 + 0.5);
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const a = (window as any).city;
          return a && !a.paused && a.duration > 258 && a.currentTime > 0;
        }),
      { timeout: 12000 },
    )
    .toBe(true);
  await page.waitForTimeout(1600);
  await page.screenshot({ path: "test-results/snow.jpg" });
  await page.mouse.move(716, 898);
  await page.waitForTimeout(900);
  await page.screenshot({ path: "test-results/winter.jpg" });
});

test("audio starts on confirmed city card before the first move", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const Native = window.Audio;
    window.Audio = class extends Native {
      constructor(src?: string) {
        super(src);
        if (src === "/city.mp3") (window as any).city = this;
      }
    };
  });
  await page.goto(process.env.URL!);
  let m = create({
    color: 0,
    minutes: 10,
    level: 2,
    wins: 3,
    disabled: [],
    frequency: 0,
    points: 0,
  });
  m.players[0].hand = [31, 4, 11, 32, 33];
  m.phase = "play";

  await page.evaluate(
    (state) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state,
        side: 0,
        code: "",
        names: ["Мария", "Оракул"],
        online: [true, true],
      })),
    m,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота").click();
  await page.mouse.move(722, 898);
  await page.waitForTimeout(720);
  await page.locator(".hand .card").first().click();
  expect(await page.evaluate(() => (window as any).city?.paused)).toBe(true);
  await page.getByText("Применить", { exact: true }).click();
  expect(await page.evaluate(() => (window as any).city?.paused)).toBe(false);
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const a = (window as any).city;
          return a && !a.paused && a.duration > 258 && a.currentTime > 0;
        }),
      { timeout: 12000 },
    )
    .toBe(true);
  await expect(page.locator(".tile.ice")).toHaveCount(4);
  await page.waitForTimeout(950);
  await page.screenshot({ path: "test-results/firstSnow.jpg" });
});
test("public lot and bot counteroffer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(process.env.URL!);
  let m = create({
    color: 0,
    minutes: 10,
    level: 2,
    wins: 3,
    disabled: [],
    frequency: 0,
    points: 0,
  });
  m.players[0].hand = [34];
  m.phase = "play";
  m = act(m, 0, { type: "card", index: 0 });
  m.auction!.card = 30;
  await page.evaluate(
    (state) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state,
        side: 0,
        code: "",
        names: ["Мария", "Оракул"],
        online: [true, true],
      })),
    m,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота").click();
  await page.getByText("Пропустить 1 ход", { exact: true }).click();
  await expect(
    page.getByText("Пропустить 3 хода", { exact: true }),
  ).toBeEnabled();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/lot.jpg" });
  await page.getByText("Пас", { exact: true }).click();
  await expect(page.locator(".bids")).toHaveCount(0);
});
