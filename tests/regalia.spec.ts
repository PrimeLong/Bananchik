import { test, expect } from "@playwright/test";
import { create } from "../src/match";
test("coin faces, draw and round", async ({ browser }) => {
  test.setTimeout(85000);
  const a = await browser.newPage(),
    b = await browser.newPage();
  await a.goto(process.env.URL!);
  await a.getByText("По сети").click();
  await a.getByText("Создать комнату").click();
  await a.locator(".lottery").waitFor();
  const side = await a.locator(".lottery").getAttribute("data-color");
  await a.waitForTimeout(2120);
  await a.screenshot({ path: "test-results/coinA.jpg" });
  await b.goto(a.url());
  await b.getByText("Войти").click();
  await expect(b.locator(".lottery")).toHaveAttribute(
    "data-color",
    side === "0" ? "1" : "0",
  );
  await b.waitForTimeout(2160);
  await b.screenshot({ path: "test-results/coinB.jpg" });
  for (const p of [a, b])
    await p.getByText("Готов", { exact: true }).last().click();
  await a.getByText("Предложить ничью").click();
  await b.getByText("Принять ничью").click();
  await expect(a.locator(".verdict")).toContainText("Ничья по соглашению");
  await a.getByText("Следующий раунд").click();
  for (const p of [a, b])
    await expect(p.locator(".lottery")).toContainText("Раунд 2");
  await a.close();
  await b.close();
});
test("new cards in the actual hand", async ({ page }) => {
  test.setTimeout(75000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const m = create({
    level: 1,
    color: 0,
    points: 0,
    wins: 3,
    disabled: [],
    minutes: 0,
    frequency: 0,
  });
  m.phase = "play";
  m.players[0].hand = [41, 40, 39];
  m.players[1].hand = [4, 33, 17];
  await page.goto(process.env.URL!);
  await page.evaluate(
    (state) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state,
        side: 0,
        code: "",
        online: [true, true],
        names: ["Саша", "Виктор"],
      })),
    m,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота", { exact: true }).click();
  const use = async (x: number, y: number) => {
    await page.mouse.move(720, 899);
    await page.waitForTimeout(700);
    const c = page.locator(".fanDock .card").first();
    const r = (await c.boundingBox())!,
      tile = (await page
        .locator('[data-x="' + x + '"][data-y="' + y + '"]')
        .boundingBox())!;
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.down();
    await page.mouse.move(tile.x + tile.width / 2, tile.y + tile.height / 2, {
      steps: 14,
    });
    await page.mouse.up();
    await page.mouse.move(980, 250);
    await page.waitForTimeout(400);
  };
  await use(1, 7);
  await page.locator('[data-x="1"][data-y="7"]').click();
  await expect(page.locator(".xpGem")).toHaveCount(1);
  await page.waitForTimeout(650);
  await page.screenshot({ path: "test-results/talent.jpg" });
  await use(3, 4);
  await expect(page.locator(".draught")).toHaveCount(2);
  await page.screenshot({ path: "test-results/draught.jpg" });
  await use(4, 4);
  await expect(page.locator(".archive .card")).toHaveCount(3);
  await page.waitForTimeout(650);
  await page.screenshot({ path: "test-results/spy.jpg" });
  await page.locator(".archive button[aria-label=Закрыть]").click();
  await page.locator('[data-x="1"][data-y="7"]').click();
  await page.locator(".tile:has(.xpGem)").click();
  await expect(page.locator(".xpFlash")).toContainText("+4 XP");
});
