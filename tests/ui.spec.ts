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
  test.setTimeout(90000);
  const a = await browser.newPage(),
    ctx = await browser.newContext();
  let b = await ctx.newPage();
  await a.goto(process.env.URL || "http://localhost:3000");
  await a.getByText("Создать комнату").click();
  await a.locator(".link").waitFor();
  await b.goto(a.url());
  await b.getByText("Войти").click();
  await b.locator(".link").waitFor();
  await b.close();
  b = await ctx.newPage();
  await b.goto(a.url());
  await b.getByText("Вернуться ·").click();
  await expect(b.locator(".link")).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await a.getByText("Готов", { exact: true }).click();
    await b.locator("aside").getByText("Готов", { exact: true }).waitFor();
    await b.locator("button.teal").click();
    await a.getByText("Ваш ход").waitFor();
    await a.locator('[data-x="4"][data-y="6"]').click();
    await a.locator('[data-x="4"][data-y="4"]').click();
    await b.getByText("Ваш ход").waitFor();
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
  await page.getByText("Применить").click({ timeout: 5000 });
  await expect(page.locator(".enchanted")).toHaveCount(1);
  await page.getByText("Расширение").click();
  await expect(page.locator(".tile")).toHaveCount(80);
  await page.getByText("Применить").click();
  await page.getByText("Готов", { exact: true }).click();
  await page.getByText("Открыть доску").click();
  await expect(page.locator(".hand .card")).toHaveCount(0);
});
