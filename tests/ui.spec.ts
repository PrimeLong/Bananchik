import { test, expect } from "@playwright/test";
for (const width of [1366, 390])
  test("local " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 });
    await page.goto(process.env.URL || "http://localhost:3000");
    await page.getByText("За одним экраном").click();
    await expect(page.locator(".unit")).toHaveCount(32);
    await page.waitForTimeout(950);
    await page.screenshot({ path: "test-results/game" + width + ".jpg" });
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
  await a.goto(process.env.URL || "http://localhost:3000");
  await a.getByText("Создать комнату").click();
  await a.locator(".link").first().waitFor();
  await b.goto(a.url());
  await b.getByText("Войти").click();
  await b.locator(".link").first().waitFor();
  await b.close();
  b = await ctx.newPage();
  await b.goto(a.url());
  await b.getByText("Вернуться ·").click();
  await expect(b.locator(".link").first()).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await a.getByText("Готов", { exact: true }).click();
    await b.locator("aside").getByText("Готов", { exact: true }).waitFor();
    await b.locator("button.teal").click();
    await a.getByText("Ваш ход").waitFor();
    await a.locator('[data-x="4"][data-y="6"]').click();
    await a.locator('[data-x="4"][data-y="4"]').click();
    await b.getByText("Ваш ход").waitFor();
    if (i === 0) {
      await expect(a.locator(".hand .card")).toHaveCount(3);
      await a.getByText("Попросить отмену хода").click();
      await b.getByText("Принять", { exact: true }).click();
      await a.getByText("Ваш ход").waitFor();
      await a.locator('[data-x="3"][data-y="6"]').click();
      await a.locator('[data-x="3"][data-y="4"]').click();
      await b.getByText("Ваш ход").waitFor();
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
test("card drag, preview, board expansion, local handoff", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = create();
  state.players[0].hand = [7, 4, 12];
  await page.goto(process.env.URL || "http://localhost:3000");
  await page.evaluate(
    (m) =>
      (localStorage.arcane2 = JSON.stringify({
        state: m,
        side: 0,
        code: "",
        online: [true, true],
        names: ["Белые", "Чёрные"],
      })),
    state,
  );
  await page.reload();
  await page.getByText("Продолжить партию").click();
  await page.getByText("Открыть доску").click();
  await page.waitForTimeout(1300);
  await page.screenshot({ path: "test-results/hand.jpg" });
  const card = await page.locator(".hand .card").first().boundingBox();
  const tile = await page.locator('[data-x="2"][data-y="7"]').boundingBox();
  await page.mouse.move(card!.x + 40, card!.y + 60);
  await page.mouse.down();
  await page.mouse.move(tile!.x + 32, tile!.y + 40, { steps: 18 });
  await page.mouse.up();
  await expect(page.locator(".enchanted")).toHaveCount(1);
  await page.getByText("Расширение").click();
  await expect(page.locator(".tile")).toHaveCount(80);
  await page.getByText("Применить").click();
  await page.getByText("Готов", { exact: true }).click();
  await page.getByText("Открыть доску").click();
  await expect(page.locator(".hand .card")).toHaveCount(0);
});
test("active spells, mythic, clock and flight", async ({ page }) => {
  const state = create();
  state.phase = "play";
  state.since = Date.now();
  state.clock = [600000, 600000];
  state.players[0].hand = [15, 18, 5];
  state.players[1].hand = [16, 17, 19];
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(process.env.URL || "http://localhost:3000");
  await page.evaluate(
    (m) =>
      (localStorage.arcane2 = JSON.stringify({
        state: m,
        side: 0,
        code: "",
        names: ["Белые", "Чёрные"],
        online: [true, true],
      })),
    state,
  );
  await page.reload();
  await page.getByText("Продолжить партию").click();
  await page.getByText("Открыть доску").click();
  await expect(page.locator("time")).toHaveCount(2);
  await page.getByText("Карты · Чёрные").click();
  await page.getByText("Башня", { exact: true }).click();
  await page.locator('[data-x="2"][data-y="2"]').click();
  await expect(page.locator(".material")).toHaveText("Чёрные +5");
  await expect(page.getByText("Ход · Белые")).toBeVisible();
  await page.reload();
  await page.getByText("Продолжить партию").click();
  await page.getByText("Открыть доску").click();
  await page.waitForTimeout(1300);
  await page.screenshot({ path: "test-results/spells.jpg" });
  const tile = page.locator('[data-x="2"][data-y="5"]');
  await page.getByText("Астрал", { exact: true }).click();
  await tile.click();
  await expect(page.locator(".material")).toHaveText("Материал равен");
  await tile.click();
  await tile.click();
  await expect(
    page.getByText("Чёрные · Перетащите", { exact: false }),
  ).toBeVisible();
  await expect(page.locator(".hand .card")).toHaveCount(2);
  await page.getByText("Звёздный легион").click();
  await page.getByText("Применить").click();
  await expect(page.locator(".material")).toHaveText("Чёрные +10");
});
