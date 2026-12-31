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
  await expect(sel.locator("option")).toHaveCount(17);
  await page.getByText("Вернуться", { exact: true }).click();
  await page.getByText("Создать комнату").click();
  await expect(page.locator(".board .sigil")).toHaveCount(1);
  await expect(page.locator(".backdrop")).toHaveAttribute("data-captures", "0");
  const tile = (x: number, y: number) =>
    page.locator('[data-x="' + x + '"][data-y="' + y + '"]');
  await tile(0, 0).click({ button: "right" });
  await expect(page.locator(".plans circle")).toHaveCount(1);
  await tile(4, 6).hover();
  await page.mouse.down({ button: "right" });
  await tile(4, 4).hover();
  await page.mouse.up({ button: "right" });
  await expect(page.locator(".plans path")).toHaveCount(1);
  await expect(page.locator(".victory")).toHaveCount(1);
  await expect(page.locator(".law")).toHaveCount(2);
  m.dead.push(m.pos.pieces.pop()!);
  push();
  await expect(page.locator(".backdrop")).toHaveAttribute("data-captures", "1");
  await page.waitForTimeout(1100);
  await page.screenshot({ path: "test-results/marks.jpg" });
  m.phase = "end";
  m.reason = "Мат";
  m.winner = 1;
  push();
  await expect(page.getByText("Поражение")).toBeVisible();
  await expect(page.locator(".shade")).toHaveCount(0);
  await expect(page.locator(".board")).toBeInViewport();
});
