import { test, expect } from "@playwright/test";
import { create } from "../src/match";
test("red threat on board", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(process.env.URL!);
  const state = create({
    color: 0,
    frequency: 0,
    minutes: 10,
    level: 3,
    wins: 3,
    disabled: [],
    points: 0,
  });
  state.phase = "play";
  state.players[0].hand = [30, 11];
  await page.evaluate((state) => {
    localStorage.arcaneSolo = JSON.stringify({
      state,
      side: 0,
      code: "",
      names: ["Саша", "Оракул"],
      online: [true, true],
    });
  }, state);
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота").click();
  await page.mouse.move(720, 899);
  await page.waitForTimeout(900);
  await page.screenshot({ path: "test-results/reds.jpg" });
  const music = page.waitForResponse((r) => r.url().includes("shadow.mp3"));
  await page.locator(".hand .redCard").click();
  await page.getByText("Применить").click();
  await music;
  await expect(page.locator(".silk")).toHaveCount(2);
  await page.waitForTimeout(2050);
  await page.screenshot({ path: "test-results/threat.jpg" });
  await page.mouse.move(720, 899);
  await page.waitForTimeout(800);
  await page
    .locator(".hand .card")
    .first()
    .dragTo(page.locator('[data-x="3"][data-y="0"]'));
  await expect(page.locator(".tile")).toHaveCount(96);
  await expect(page.locator('[data-y="11"]')).toHaveCount(8);
  await page.waitForTimeout(850);
  const rect = (await page.locator(".west").boundingBox())!;
  expect(rect.width / rect.height).toBeCloseTo(133 / 778, 2);
  await page.screenshot({ path: "test-results/tall.jpg" });
});
test("online opponent sees the effect end and previous audio resume", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const state = create();
  state.phase = "play";
  state.pos.red = { side: 1, left: 1, ids: ["1p4"] };
  state.pos.order = { from: 1, to: 18, ply: 3 };
  state.pos.red.target = 51;
  let push = () => {};
  await page.addInitScript(() => {
    const Native = window.Audio;
    (window as any).voices = [];
    window.Audio = class extends Native {
      constructor(src?: string) {
        super(src);
        (window as any).voices.push(this);
      }
    } as typeof Audio;
  });
  await page.routeWebSocket("**/ws", (ws) => {
    push = () =>
      ws.send(
        JSON.stringify({
          state,
          side: 0,
          code: "RED",
          online: [true, true],
          names: ["Саша", "Аня"],
          version: 1,
          now: Date.now(),
        }),
      );
    ws.onMessage(push);
  });
  await page.goto(process.env.URL!);
  await page.getByText("По сети").click();
  await page.getByText("Создать комнату").click();
  await expect(page.locator(".guard")).toHaveCount(1);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as any).voices.some(
          (a: HTMLAudioElement) =>
            a.src.endsWith("shadow.mp3") && !a.paused && a.currentTime > 0,
        ),
      ),
    )
    .toBe(true);
  await expect(page.locator(".march")).toHaveCSS("opacity", "0");
  await page.screenshot({ path: "test-results/blackRed.jpg" });
  delete state.pos.red;
  delete state.pos.order;
  state.pos.pieces = state.pos.pieces.filter((p) => p.y * 8 + p.x !== 51);
  state.pos.impact = { cell: 51, hit: true, ply: 4 };
  push();
  await expect(page.locator(".detonation")).toHaveCount(1);
  await page.waitForTimeout(445);
  await page.screenshot({ path: "test-results/flight.jpg" });
  await page.waitForTimeout(315);
  await page.screenshot({ path: "test-results/burst.jpg" });
  await expect(page.locator(".detonation")).toHaveCount(0);
  await expect(page.locator(".silk,.guard,.commander")).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>(window as any).voices.some((a:HTMLAudioElement)=>a.src.endsWith("shadow.mp3")&&!a.paused))).toBe(true)
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as any).voices
          .filter((a: HTMLAudioElement) => !a.paused)
          .map((a: HTMLAudioElement) => a.src.endsWith("shadow.mp3")),
      ), {timeout:14000},
    )
    .toEqual([false]);
});
