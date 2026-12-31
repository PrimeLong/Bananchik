import { test, expect } from "@playwright/test";
import { create } from "../src/match";
for (const mode of ["reduce", "no-preference"] as const)
  test("real move and bombardment " + mode, async ({ page }) => {
    test.setTimeout(70000);
    await page.emulateMedia({ reducedMotion: mode });
    await page.setViewportSize({ width: 1440, height: 900 });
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
    state.pos.red = { side: 1, left: 7, ids: [], target: 51 };
    await page.addInitScript((state) => {
      localStorage.arcaneSolo = JSON.stringify({
        state,
        side: 0,
        code: "",
        names: ["Саша", "Оракул"],
        online: [true, true],
      });
    }, state);
    await page.goto(process.env.URL || "http://localhost:3142");
    await page.getByText("Продолжить игру").click();
    await page.getByText("Против бота").click();
    await page.waitForTimeout(1800);
    await page.locator('[data-x="0"][data-y="6"]').click();
    await page.locator('[data-x="0"][data-y="5"]').click();
    await page.locator(".detonation").waitFor();
    const count = () =>
      page.locator(".detonation").evaluate((node: HTMLCanvasElement) => {
        const { width, height } = node;
        const data = node
          .getContext("2d")!
          .getImageData(0, 0, width, height).data;
        let pixels = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 30) pixels++;
        return pixels / (width * height);
      });
    await page.waitForTimeout(420);
    const flight = await count();
    await page.screenshot({ path: "test-results/fall-" + mode + ".jpg" });
    await page.waitForTimeout(330);
    const fire = await count();
    await page.screenshot({ path: "test-results/fire-" + mode + ".jpg" });
    console.log({ mode, flight, fire });
    expect(flight).toBeGreaterThan(0.0003);
    expect(fire).toBeGreaterThan(0.006);
  });
