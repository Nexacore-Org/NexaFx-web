import { expect, type Page } from "@playwright/test";

export function uniqueEmail(prefix = "user"): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

/** Assert no access/refresh tokens in localStorage, sessionStorage or non-httpOnly cookies. */
export async function assertNoClientTokenLeak(page: Page): Promise<void> {
  const storageLeaks = await page.evaluate(() => {
    const tokenPattern = /token|access|refresh|jwt|session/i;
    const jwtPattern = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/;
    const leaks: Array<{ area: string; key: string }> = [];

    const scan = (storage: Storage, area: string) => {
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index) ?? "";
        const value = storage.getItem(key) ?? "";
        if (
          tokenPattern.test(key) ||
          (value.length > 0 &&
            (tokenPattern.test(value) || jwtPattern.test(value)))
        ) {
          leaks.push({ area, key });
        }
      }
    };

    scan(window.localStorage, "localStorage");
    scan(window.sessionStorage, "sessionStorage");
    return leaks;
  });

  expect(storageLeaks, "no auth tokens in browser storage").toEqual([]);

  const cookies = await page.context().cookies();
  const readableSecrets = cookies.filter(
    (cookie) =>
      !cookie.httpOnly &&
      cookie.value.length > 0 &&
      /token|access|refresh|jwt|session/i.test(cookie.name),
  );
  expect(readableSecrets, "no non-httpOnly token cookies").toEqual([]);
}

export async function signupViaUi(
  page: Page,
  email: string,
  password = "Password1!",
): Promise<void> {
  await page.goto("/signup");
  await page.getByLabel("First Name").fill("Test");
  await page.getByLabel("Last Name").fill("User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm Password").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /sign up/i }).click();
  await expect(page).toHaveURL(/\/verify/);
}

export async function loginViaUi(
  page: Page,
  email: string,
  password = "Password1!",
): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

export async function loginAs(page: Page, email: string, password: string) {
  await loginViaUi(page, email, password);
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: /logout|sign out|log out/i }).click();
  await page.waitForURL(/\/login/);
}
