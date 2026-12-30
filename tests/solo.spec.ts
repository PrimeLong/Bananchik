import { test, expect } from "@playwright/test";
test("solo from setup to match result", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto(process.env.URL || "http://localhost:3102");
  await page.getByText("Против бота", { exact: true }).click();
  await page.waitForTimeout(600);await page.screenshot({path:"test-results/setup.jpg",fullPage:true})
  await page.getByText("Начать партию").click();
  for (let i = 0; i < 3; i++) {
    await page
      .getByText("Готов", { exact: true })
      .filter({ visible: true })
      .last()
      .click();
    await expect
      .poll(
        () =>
          page.evaluate(() => JSON.parse(localStorage.arcaneSolo).state.phase),
        { timeout: 25000 },
      )
      .toBe("play");
    if (i === 0) {
      await page.locator('[data-x="4"][data-y="6"]').click();
      await page.locator('[data-x="4"][data-y="4"]').click();
      await expect
        .poll(
          () =>
            page.evaluate(() => JSON.parse(localStorage.arcaneSolo).state.ply),
          { timeout: 18000 },
        )
        .toBe(2);
    }
    await page.getByText("Сдать раунд", { exact: true }).click();
    await page.getByText("Сдаться", { exact: true }).click();
    if (i < 2) await page.getByText("Следующий раунд").click();
  }
  await expect(page.getByText("МАТЧ ЗАВЕРШЁН")).toBeVisible();
});
