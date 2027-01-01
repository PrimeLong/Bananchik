import { test, expect } from "@playwright/test";
import { create } from "../src/match";
test("Collection, night mode, duel, XP and no duplicate on reload", async ({
  page,
}) => {
  test.setTimeout(110000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const url = process.env.URL || "http://localhost:3102";
  await page.goto(url);
  await expect(page.getByText("За одним экраном")).toHaveCount(0);
  await page.mouse.move(1250, 700);
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/home.jpg" });
  await page.getByTitle("Тёмная тема").click();
  await page.getByTitle("Тёмная тема").click();
  await page.getByText("Коллекция").click();
  await expect(page.locator(".album button")).toHaveCount(5);
  await page.waitForTimeout(600);
  await page.screenshot({ path: "test-results/catalog.jpg" });
  await page.getByPlaceholder("Поиск по названию").fill("Обмен");
  await expect(page.locator("article h3")).toHaveText("Обмен");
  const m = create({
    level: 4,
    color: 0,
    wins: 2,
    points: 0,
    minutes: 10,
    frequency: 0,
    disabled: [],
  });
  m.phase = "play";
  m.started = Date.now() - 121000;
  m.clock = [600000, 600000];
  m.since = Date.now();
  m.players[0].hand = [29, 13, 18, 21];
  await page.evaluate((state) => {
    localStorage.chessXP = "94";
    localStorage.arcaneSolo = JSON.stringify({
      state,
      side: 0,
      code: "",
      names: ["Саша", "Оракул"],
      online: [true, true],
    });
  }, m);
  await page.reload();
  await expect(page.locator("main")).toHaveClass(/night/);
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота").click();
  await page.mouse.move(720, 717);
  await page.mouse.move(720, 899);
  await expect(page.locator(".fanDock .card")).toHaveCount(4);
  await page.waitForTimeout(1100);
  await page.screenshot({ path: "test-results/night.jpg" });
  await page.locator(".fanDock .trick").click();
  await page.getByText("Применить").click();
  await expect(page.locator(".myCards button")).toHaveCount(6);
  await expect(page.locator(".backs b")).toHaveCount(6);
  await expect(page.locator(".duelClock time")).toBeVisible();
  await page.waitForTimeout(350);
  await page.screenshot({ path: "test-results/duel.jpg" });
  await page
    .locator(".myCards button")
    .first()
    .dragTo(page.locator(".board .bout"));
  await expect(page.locator(".tricks .playingCard").first()).toBeVisible();
  await expect(page.locator(".duelAction button")).toBeVisible({
    timeout: 10000,
  });
  await page.getByText("Уступить", { exact: true }).click();
  await page.getByText("Уступить дуэль", { exact: true }).click();
  await expect(page.locator(".duelRoom")).toHaveCount(0);
  await expect(page.locator(".trophies")).toHaveCount(0);
  await expect(page.locator(".fanDock .card")).toHaveCount(3);
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.arcaneSolo);
    g.state.phase = "end";
    g.state.winner = 0;
    g.state.awards = [{ id: "demo", side: 0, round: 1, amount: 19 }];
    localStorage.arcaneSolo = JSON.stringify(g);
  });
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота").click();
  await expect(page.locator(".reward strong")).toHaveText("+19 XP");
  await page.screenshot({ path: "test-results/xp.jpg" });
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота").click();
  expect(await page.evaluate(() => localStorage.chessXP)).toBe("113");
});
test("Phone collection and trophy on the board", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(process.env.URL || "http://localhost:3102");
  await page.waitForTimeout(600);
  await page.screenshot({ path: "test-results/phone.jpg" });
  await page.getByText("Коллекция").click();
  await page.getByLabel("Следующая карта").click();
  await expect(page.locator("article h3")).toHaveText("Красная угроза");
  await page.getByLabel("Следующая карта").click();
  await expect(page.locator("article h3")).toHaveText("Город должен жить");
  await page.waitForTimeout(600);
  await page.screenshot({ path: "test-results/album390.jpg" });
  const rect = (await page
    .locator(".album button[aria-pressed=true]")
    .boundingBox())!;
  expect(Math.abs(rect.x + rect.width / 2 - 195)).toBeLessThan(8);
  const state = create({
    level: 4,
    color: 0,
    wins: 2,
    points: 0,
    minutes: 10,
    frequency: 0,
    disabled: [],
  });
  state.phase = "play";
  state.prize = { side: 0, choices: [18, 13, 19], started: Date.now() };
  await page.evaluate(
    (state) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state,
        side: 0,
        code: "",
        names: ["Аня", "Оракул"],
        online: [true, true],
      })),
    state,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота").click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: "test-results/prize.jpg" });
  await page.locator(".trophies button").first().click();
  await expect(page.locator(".hand .card strong")).toHaveText("Императрица");
});
test("idle short duel and settings on phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(process.env.URL!);
  await page.getByTitle("Настройки").click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/mobilePlayer.jpg" });
  const state = create({
    level: 2,
    color: 0,
    wins: 2,
    minutes: 10,
    frequency: 0,
    disabled: [],
    points: 0,
  });
  state.phase = "play";
  state.players[0].hand = [29];
  await page.evaluate(
    (state) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state,
        side: 0,
        code: "",
        names: ["Мария", "Оракул"],
        online: [true, true],
      })),
    state,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота").click();
  await page.mouse.move(195, 842);
  await page.waitForTimeout(600);
  await page.locator(".hand .trick").click();
  await page.getByText("Применить").click();
  await expect(page.locator(".backs b")).toHaveCount(6);
  await page.waitForTimeout(550);
  await page.screenshot({ path: "test-results/mobileDuel.jpg" });
  expect((await page.locator(".bout").boundingBox())!.width).toBeGreaterThan(
    300,
  );
  await expect(page.locator(".myCards button")).toHaveCount(5, {
    timeout: 12500,
  });
});
test("catalog ban seals a card and a past objective is visible", async ({
  page,
}) => {
  test.setTimeout(80000);
  const state = create({
    minutes: 0,
    points: 0,
    frequency: 0,
    level: 1,
    color: 0,
    wins: 2,
    disabled: [],
  });
  state.phase = "play";
  state.players[0].hand = [35, 36, 37, 38];
  state.roundId = "test-history";
  state.goals = [{ id: 21, s: 0, progress: 0, target: 4 }];
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(process.env.URL || "http://localhost:3102");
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
  await page.getByText("Против бота", { exact: true }).click();
  await page.mouse.move(720, 899);
  await page.waitForTimeout(800);
  const art = page.locator(".fanDock .card .art");
  await expect(art).toHaveCount(4);
  await page.evaluate(async () => {
    const image = new Image();
    image.src = "/edicts.webp";
    await image.decode();
  });
  for (let i = 0; i < 4; i++) {
    await expect(art.nth(i)).toHaveCSS("background-image", /edicts.webp/);
    await expect(art.nth(i)).toHaveCSS(
      "background-position",
      (i % 2) * 100 + "% " + Math.floor(i / 2) * 100 + "%",
    );
  }
  await page.screenshot({ path: "test-results/illustrations.jpg" });
  await page.locator(".fanDock .card").first().click();
  await expect(page.locator('.banShelf .art[style*="edicts"]')).toHaveCount(4);
  await page.getByPlaceholder("Поиск по каталогу").fill("Отступление");
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/ban.jpg" });
  await page.locator(".banShelf button").click();
  await expect(page.locator(".fanDock .ironSeal")).toHaveCount(1);
  await page.mouse.move(950, 350);
  await page.waitForTimeout(500);
  await page.locator('[data-x="4"][data-y="6"]').click();
  await page.locator('[data-x="4"][data-y="4"]').click();
  await expect(page.getByTitle("Все ходы раунда")).toContainText("2", {
    timeout: 20000,
  });
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота", { exact: true }).click();
  await page.getByTitle("Все ходы раунда").click();
  await expect(page.locator(".moveList button")).toHaveCount(3);
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/log.jpg" });
  await page.locator(".moveList button").nth(1).click();
  await expect(page.locator(".replay .objective")).toContainText(
    "Превосходство",
  );
  await page.waitForTimeout(650);
  await page.screenshot({ path: "test-results/ledger.jpg" });
});
