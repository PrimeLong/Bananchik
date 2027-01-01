import { test, expect } from "@playwright/test";
import { create } from "../src/match";
import { publicState } from "../src/validate";
test("marks, captured backdrop, hidden gem, final board and dislikes", async ({
  page,
}) => {
  test.setTimeout(100000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const m = create();
  m.phase = "play";
  m.clock = [600000, 600000];
  m.players[0].hand = [21, 25, 27];
  m.goals = [{ id: 21, s: 0, progress: 0, target: 4 }];
  m.pos.pieces[16].mods = ["super"];
  m.pos.portals = [25, 38];
  let push = () => {};
  await page.routeWebSocket("**/ws", (ws) => {
    push = () =>
      ws.send(
        JSON.stringify({
          state: publicState(m, 0),
          side: 0,
          code: "ABC",
          version: 1,
          online: [true, true],
          names: ["Александр", "Соперник"],
          now: Date.now(),
        }),
      );
    ws.onMessage(push);
  });
  await page.goto(process.env.URL || "http://localhost:3102");
  await page.getByTitle("Настройки").click();
  const sel = page.getByLabel("Выбор музыки");
  const before = await sel.inputValue();
  await page.getByText("Не нравится · пропускать").click();
  await expect(sel.locator('option[value="' + before + '"]')).toHaveCount(0);
  await page.reload();
  await page.getByTitle("Настройки").click();
  await expect(sel.locator('option[value="' + before + '"]')).toHaveCount(0);
  await page.getByText(/Вернуть скрытые/).click();
  await expect(sel.locator("option")).toHaveCount(46);
  await page.getByText("Вернуться", { exact: true }).click();
  await page.screenshot({ path: "test-results/menu.jpg" });
  await page.getByText("По сети").click();
  await page.getByText("Создать комнату").click();
  await expect(page.locator(".board .sigil")).toHaveCount(1);
  await expect(page.locator(".backdrop")).toHaveAttribute("data-captures", "0");
  const tile = (x: number, y: number) =>
    page.locator('[data-x="' + x + '"][data-y="' + y + '"]');
  await tile(0, 0).click({ button: "right" });
  await page.screenshot({ path: "test-results/wheel.jpg" });
  await page.getByTitle("Прыжок").click();
  await expect(page.locator(".pieceNote")).toHaveAttribute("data-symbol", "♞");
  await tile(4, 6).hover();
  await page.mouse.down({ button: "right" });
  await tile(4, 4).hover();
  await page.mouse.up({ button: "right" });
  await expect(page.locator(".plans path")).toHaveCount(1);
  await tile(4, 6).click();
  await tile(4, 6).click();
  await expect(page.locator(".tile.chosen")).toHaveCount(0);
  await expect(page.locator(".plans path")).toHaveCount(1);
  await expect(page.locator(".victory")).toHaveCount(1);
  await expect(page.locator(".law")).toHaveCount(2);
  m.dead.push(m.pos.pieces.pop()!);
  push();
  await expect(page.locator(".backdrop")).toHaveAttribute("data-captures", "1");
  await page.waitForTimeout(1100);
  await page.mouse.move(
    page.viewportSize()!.width / 2,
    page.viewportSize()!.height - 4,
  );
  await page.waitForTimeout(650);
  await page.screenshot({ path: "test-results/marks.jpg" });
  m.ply = 1;
  m.pos.pieces[16].y = 2;
  push();
  await page.getByTitle("Все ходы раунда").click();
  await expect(page.locator(".moveList button")).toHaveCount(2);
  await page.getByLabel("Закрыть", { exact: true }).click();
  await page.getByTitle("Предыдущий ход").click();
  await expect(page.locator(".replay")).toBeVisible();
  await expect(page.locator(".objective").first()).toBeVisible();
  await page.getByTitle("Следующий ход", { exact: true }).click();
  await expect(page.locator(".pieceNote")).toHaveCount(1);
  m.phase = "end";
  m.reason = "Мат";
  m.winner = 1;
  push();
  await expect(page.getByText("Поражение")).toBeVisible();
  await expect(page.locator(".shade")).toHaveCount(0);
  await expect(page.locator(".board")).toBeInViewport();
});
test("Expansion follows top and side drops without confirmation", async ({
  page,
}) => {
  test.setTimeout(65000);
  const m = create();
  m.players[1].points = 0;
  m.players[0].hand = [4, 4];
  await page.goto(process.env.URL || "http://localhost:3102");
  await page.evaluate(
    (state) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state: {
          ...state,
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
    m,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота", { exact: true }).click();

  for (const [x, y, w, h] of [
    [3, 0, 8, 10],
    [7, 4, 10, 10],
  ]) {
    await page.waitForTimeout(1000);
    await page.mouse.move(
      page.viewportSize()!.width / 2,
      page.viewportSize()!.height - 4,
    );
    await page.waitForTimeout(520);
    const card = (await page.locator(".hand .card").first().boundingBox())!;
    const tile = (await page
      .locator('[data-x="' + x + '"][data-y="' + y + '"]')
      .boundingBox())!;
    await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
    await page.mouse.down();
    await page.mouse.move(tile.x + tile.width / 2, tile.y + tile.height / 2, {
      steps: 18,
    });
    await page.mouse.up();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const { w, h } = JSON.parse(localStorage.arcaneSolo).state.pos;
          return [w, h];
        }),
      )
      .toEqual([w, h]);
  }
});
test("Rejected promotion releases the board, law stays anonymous", async ({
  page,
}) => {
  const m = create();
  m.phase = "play";
  m.laws = [{ id: 24, s: 1 }];
  m.pos.pieces = m.pos.pieces.filter((f) => !["1p0", "1r0"].includes(f.id));
  m.pos.pieces.find((f) => f.id === "0p0")!.y = 1;
  m.memory = [{ id: "0p0", t: "p", count: 1, capture: false, board: 0 } as any];
  await page.goto(process.env.URL || "http://localhost:3102");
  await page.evaluate(
    (state) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state: {
          ...state,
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
    m,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота", { exact: true }).click();

  await expect(page.locator(".veilLaw")).toBeVisible();
  const click = (x: number, y: number) =>
    page.locator('[data-x="' + x + '"][data-y="' + y + '"]').click();
  for (const mode of ["close", "escape", "reject"]) {
    await click(0, 1);
    await click(0, 0);
    await expect(page.locator(".promotion")).toBeVisible();
    if (mode === "close") await page.locator(".dismiss").click();
    else if (mode === "escape") await page.keyboard.press("Escape");
    else await page.getByText("Ферзь", { exact: true }).click();
    await expect(page.locator(".promotion")).toHaveCount(0);
  }
  await expect(page.locator(".error")).toContainText("закона");
  await click(4, 6);
  await click(4, 4);
  await expect(page.locator(".replayBar")).toBeVisible();
});
test("Wide board keeps square sprites, shared goal leader, moving background and wheel pages", async ({
  page,
}) => {
  test.setTimeout(65000);
  await page.setViewportSize({ width: 1536, height: 960 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const m = create();
  m.phase = "play";
  m.players[0].hand = [4, 13, 6, 7, 8, 36];
  m.dead.push({ id: "astral", t: "a", s: 1, x: 0, y: 3, mods: [] });
  m.pos.w = 10;
  for (const f of m.pos.pieces) f.x++;
  m.dead.push(
    ...m.pos.pieces.filter((f) => ["0n1", "0p0", "1n1"].includes(f.id)),
  );
  m.pos.pieces = m.pos.pieces.filter((f) => !m.dead.includes(f));
  m.goals = [{ s: 0, id: 21, target: 4, progress: 0 }];
  m.laws = [{ id: 24, s: 1 }];
  await page.goto(process.env.URL || "http://localhost:3102");
  await page.evaluate(
    (state) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state: {
          ...state,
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
        names: ["Саша", "Виктор"],
      })),
    m,
  );
  await page.reload();
  await page.getByText("Продолжить игру").click();
  await page.getByText("Против бота", { exact: true }).click();

  await expect(page.locator(".standing").first()).toContainText("Виктор1/4");
  await page.waitForTimeout(1300);
  const box = await page.locator(".unit .sprite").first().boundingBox();
  expect(Math.abs(box!.width - box!.height)).toBeLessThan(0.1);
  const shot = () =>
    page.screenshot({ clip: { x: 30, y: 115, width: 240, height: 355 } });
  const before = await shot();
  await page.waitForTimeout(850);
  expect(before.equals(await shot())).toBe(false);
  await page.screenshot({ path: "test-results/wide.jpg" });
  await page.mouse.move(
    page.viewportSize()!.width / 2,
    page.viewportSize()!.height - 4,
  );
  await page.waitForTimeout(750);
  await expect(page.locator(".backdrop")).toHaveAttribute("data-captures", "4");
  await expect(page.locator(".fanDock .card")).toHaveCount(5);
  await expect(page.locator(".handCount")).toHaveText("6");
  await page.screenshot({ path: "test-results/five.jpg" });
  await page.mouse.wheel(0, 400);
  await expect(page.locator(".fanDock .card").first()).toHaveAttribute(
    "data-index",
    "1",
  );
});
test("Last card reopens after leaving the edge and cancelling a drag", async ({
  page,
}) => {
  test.setTimeout(60000);
  const state = create();
  state.players[0].hand = [7];
  await page.goto(process.env.URL || "http://localhost:3102");
  await page.evaluate(
    (state) =>
      (localStorage.arcaneSolo = JSON.stringify({
        state: {
          ...state,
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

  const dock = page.locator(".fanDock"),
    card = dock.locator(".card");
  await expect(dock.locator("button")).toHaveCount(0);
  const edge = async () => {
    await page.mouse.move(640, 718);
    await expect(page.locator(".fanDock.open")).toHaveCount(1);
    await page.waitForTimeout(450);
  };
  for (let n = 0; n < 2; n++) {
    await edge();
    await page.mouse.move(25, 200);
    await expect(page.locator(".fanDock.open")).toHaveCount(0);
  }
  for (const cancel of [true, false]) {
    await edge();
    const rect = (await card.boundingBox())!,
      target = (await page.locator('[data-x="2"][data-y="7"]').boundingBox())!;
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      target.x + target.width / 2,
      target.y + target.height / 2,
      { steps: 12 },
    );
    await expect(page.locator(".dropAim")).toHaveCount(1);
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(page.locator(".dropAim")).toHaveCount(0);
    await expect(card).toHaveCount(cancel ? 1 : 0);
  }
  await expect(page.locator(".enchanted")).toHaveCount(1);
});
