import { test, expect } from "@playwright/test";
for (const width of [1366, 390])
  test("local " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 });
    await page.goto(process.env.URL || "http://localhost:3000");
    await page.getByText("Против бота", { exact: true }).click();
    await page.getByText("Начать партию").click();
    await expect(page.locator(".unit")).toHaveCount(32);
    await page.waitForTimeout(950);
    await page.screenshot({ path: "test-results/game" + width + ".jpg" });
    if (width === 390)
      await expect(page.getByText("Готов", { exact: true })).toBeInViewport();
    await page.getByText("Купить карту").click();
    await expect(page.locator(".card").first()).toBeInViewport();
    await expect(page.locator(".board")).toBeInViewport();
  });
test("three online rounds and reopening the browser tab", async ({
  browser,
}) => {
  test.setTimeout(150000);
  const a = await browser.newPage(),
    ctx = await browser.newContext();
  let b = await ctx.newPage();
  await a.addInitScript(() => (localStorage.chessXP = "2200"));
  await a.goto(process.env.URL || "http://localhost:3000");
  await a.getByText("По сети").click();
  await a.getByText("Создать комнату").click();
  await a.locator(".link").first().waitFor();
  await b.goto(a.url());
  await b.getByText("Войти").click();
  await b.locator(".link").first().waitFor();
  await expect(b.locator(".rankSeal").first()).toContainText("12");
  await b.close();
  b = await ctx.newPage();
  await b.goto(a.url());
  await b.getByText("Вернуться ·").click();
  await expect(b.locator(".link").first()).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await a.getByText("Готов", { exact: true }).click();
    await b.locator("aside").getByText("Готов", { exact: true }).waitFor();
    await b.locator("button.teal").click();
    await a.locator(".table.play").waitFor();
    await b.locator(".table.play").waitFor();
    const [white, black] = (await a
      .getByText("Ваш ход", { exact: true })
      .count())
      ? [a, b]
      : [b, a];
    await white.getByText("Ваш ход").waitFor();
    await white.locator('[data-x="4"][data-y="6"]').click();
    await white.locator('[data-x="4"][data-y="4"]').click();
    await black.getByText("Ваш ход").waitFor();
    if (i === 0) {
      await expect(white.locator(".hand .card")).toHaveCount(3);
      await white.getByText("Попросить отмену хода").click();
      await black.getByText("Принять", { exact: true }).click();
      await white.getByText("Ваш ход").waitFor();
      await white.locator('[data-x="3"][data-y="6"]').click();
      await white.locator('[data-x="3"][data-y="4"]').click();
      await black.getByText("Ваш ход").waitFor();
    }
    await b.getByText("Сдать раунд", { exact: true }).click();
    await b.getByText("Сдаться", { exact: true }).click();
    await a.getByText("Победа", { exact: true }).waitFor();
    if (i < 2) {
      await a.getByText("Следующий раунд").click();
      await b.getByText("Улучшения", { exact: true }).waitFor();
    }
  }
  await expect(b.getByText("МАТЧ ЗАВЕРШЁН")).toBeVisible();
  await ctx.close();
  await a.close();
});
import { create } from "../src/match";
test("card drag, preview, board expansion, solo handoff", async ({ page }) => {
  test.setTimeout(65000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = create();
  state.players[0].hand = [7, 4, 12];
  state.players[1].points = 0; // Keep the initial board stable while measuring drag targets.
  await page.goto(process.env.URL || "http://localhost:3000");
  await page.evaluate(
    (m) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state: {
          ...m,
          config: {
            minutes: 10,
            level: 1,
            color: 0,
            points: 0,
            disabled: [],
            frequency: 0,
            wins: 3,
          },
        },
        side: 0,
        code: "",
        online: [true, true],
        names: ["Белые", "Чёрные"],
      })),
    state,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота", { exact: true }).click();

  await page.waitForTimeout(1300);
  await page.mouse.move(
    page.viewportSize()!.width / 2,
    page.viewportSize()!.height - 4,
  );
  await page.waitForTimeout(550);
  await page.screenshot({ path: "test-results/hand.jpg" });
  const card = await page.locator(".hand .card").first().boundingBox();
  const tile = await page.locator('[data-x="2"][data-y="7"]').boundingBox();
  await page.mouse.move(card!.x + 40, card!.y + 60);
  await page.mouse.down();
  await page.mouse.move(tile!.x + 32, tile!.y + 40, { steps: 18 });
  await expect(page.locator(".dropAim")).toHaveCount(1);
  await expect(page.locator(".fanDock .hand")).not.toBeInViewport();
  const ghost = (await page.locator(".cardGhost .card").boundingBox())!;
  expect(ghost.x).toBeGreaterThan(tile!.x + tile!.width);
  await page.screenshot({ path: "test-results/drag.jpg" });
  await page.mouse.up();
  await expect(page.locator(".enchanted")).toHaveCount(1);
  await page.waitForTimeout(500);
  await page.mouse.move(
    page.viewportSize()!.width / 2,
    page.viewportSize()!.height - 4,
  );
  await page.waitForTimeout(550);
  await page.getByText("Расширение").click();
  await expect(page.locator(".tile")).toHaveCount(80);
  await page.getByText("Применить").click();
  await page.getByRole("button", { name: "Готов", exact: true }).click();

  await expect(
    page.getByRole("button", { name: "Готов", exact: true }),
  ).toBeHidden();
});
test("active spells, mythic, clock and flight", async ({ page }) => {
  test.setTimeout(90000);
  const state = create();
  state.phase = "play";
  state.since = Date.now();
  state.clock = [600000, 600000];
  state.players[0].hand = [15, 19, 5];
  state.players[1].hand = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(process.env.URL || "http://localhost:3000");
  await page.evaluate(
    (m) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state: {
          ...m,
          config: {
            minutes: 10,
            level: 1,
            color: 0,
            points: 0,
            disabled: [],
            frequency: 0,
            wins: 3,
          },
        },
        side: 0,
        code: "",
        names: ["Белые", "Чёрные"],
        online: [true, true],
      })),
    state,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота", { exact: true }).click();

  await expect(page.locator("time")).toHaveCount(1);
  await page.waitForTimeout(1300);
  await page.screenshot({ path: "test-results/spells.jpg" });
  const tile = page.locator('[data-x="2"][data-y="5"]');
  await page.mouse.move(
    page.viewportSize()!.width / 2,
    page.viewportSize()!.height - 4,
  );
  await page.waitForTimeout(550);
  await page.getByText("Астрал", { exact: true }).click();
  await tile.click();
  await expect(page.locator(".material")).toHaveText("Белые +5");
  await expect(page.locator(".ice")).toHaveCount(1);
  await expect(page.locator(".hand .card")).toHaveCount(2);
  await page.mouse.move(
    page.viewportSize()!.width / 2,
    page.viewportSize()!.height - 4,
  );
  await page.waitForTimeout(550);
  await page.getByText("Звёздный легион").click();
  await page.getByText("Применить").click();
  await expect(page.locator(".material")).toHaveText("Белые +15");
});
test("studio background and private signals", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1600, height: 900 });
  let push: (state: any) => void = () => {};
  await page.routeWebSocket("**/ws", (ws) => {
    push = (state) =>
      ws.send(
        JSON.stringify({
          state,
          code: "TEST",
          version: 1,
          side: 0,
          names: ["Белые", "Чёрные"],
          online: [true, true],
          now: Date.now(),
        }),
      );
    ws.onMessage(() => push(create()));
  });
  await page.goto(process.env.URL || "http://localhost:3000");
  await page.getByText("По сети").click();
  await page.getByText("Создать комнату").click();
  await page.locator(".board").waitFor();
  await expect(page.locator(".backdrop canvas")).toHaveCount(0);
  await expect(page.locator(".pager,.taken,.signal")).toHaveCount(0);
  await expect(page.locator(".board .sculpted")).toHaveCount(32);
  await page.mouse.move(280, 400);
  await page.waitForTimeout(1100);
  await page.screenshot({ path: "test-results/studio.jpg" });
  const m = create();
  m.phase = "play";
  m.players[1].plays = 1;
  push(m);
  await expect(page.locator(".secret .deck")).toBeAttached();
  await expect(page.locator(".secret .art")).toHaveCount(0);
  m.ply = 10;
  m.pos.holes = [27];
  m.event = "Разлом · клетка d5 исчезла";
  push(m);
  await expect(page.locator(".incident")).toContainText("клетка d5", {
    timeout: 12000,
  });
  await page.waitForTimeout(850);
  await page.screenshot({ path: "test-results/event.jpg" });
});
