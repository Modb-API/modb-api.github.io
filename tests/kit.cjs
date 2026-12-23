// Start tests/preview.py first. No deployment, analytics, credentials or model requests.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const fs = require("node:fs");
const root = "http://127.0.0.1:4312";
const coding = "/ai-coding-api-guide/",
  cost = "/ai-api-cost-calculator/",
  switching = "/ai-model-compare/switching/",
  error = "/ai-api-error-guide/",
  tracker = "/ai-model-price-tracker/",
  generator = "/ai-api-code-generator/";
const main = 'a[href^="https://modbapi.com/zh/?"]';
const pages = async (path) =>
  [
    ...(await (await fetch(root + path + "sitemap.xml")).text()).matchAll(
      /<loc>([^<]+)<\/loc>/g,
    ),
  ].map((m) => new URL(m[1]).pathname);
(async () => {
  const browser = await chromium.launch({
    channel: process.env.KIT_BROWSER || "chrome",
    headless: true,
  });
  try {
    const all = await pages("/");
    assert.equal(new Set(all).size, 40);
    const local = ["/", "/setup/"];
    for (const path of [
      coding,
      error,
      cost,
      tracker,
      "/ai-model-compare/",
      generator,
    ])
      local.push(...(await pages(path)));
    assert.equal(new Set(local).size, 21);
    const ctx = await browser.newContext({
      viewport: { width: 375, height: 800 },
    });
    await ctx.addInitScript(() => {
      for (const key of ["localStorage", "sessionStorage"])
        Object.defineProperty(window, key, {
          get() {
            throw Error("storage blocked");
          },
        });
      Object.defineProperty(navigator, "clipboard", { value: undefined });
    });
    let broken = [],
      external = [],
      requests = [],
      errors = [],
      logs = [];
    await ctx.route("**/*", (route) => {
      const url = route.request().url();
      requests.push(url);
      if (url.startsWith(root + "/")) return route.continue();
      external.push(url);
      return route.abort();
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(4500);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) broken.push(r.url());
    });
    p.on("console", (msg) => logs.push(msg.text()));
    const go = (path) => p.goto(root + path);
    const text = (id) => p.locator(id).innerText();
    const href = async (selector) =>
      new URL(await p.locator(selector).first().getAttribute("href"), root);
    const screenshot = async (name) => {
      if (process.env.KIT_SHOTS)
        await p.screenshot({
          path: `${process.env.KIT_SHOTS}/${name}.png`,
          fullPage: true,
        });
    };
    const noJS = await browser.newPage({ javaScriptEnabled: false });
    const titles = new Set();
    for (const path of local) {
      assert(all.includes(path));
      await go(path);
      assert.equal(
        await p.locator("link[rel=canonical]").getAttribute("href"),
        "https://kit.modbapi.com" + path,
      );
      const ld = JSON.parse(
        await p.locator('script[type="application/ld+json"]').textContent(),
      );
      assert.equal(ld.url, "https://kit.modbapi.com" + path);
      titles.add(await p.title());
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        path + " overflows",
      );
      assert.equal((await href(main)).searchParams.get("utm_source"), "kit");
      await noJS.goto(root + path);
      assert((await noJS.locator("main").innerText()).length > 80);
      assert.equal(
        new URL(
          await noJS.locator(main).first().getAttribute("href"),
        ).searchParams.get("utm_source"),
        "kit",
      );
      if (path.startsWith(coding + "clients/")) {
        const original = await text("#result");
        assert.equal(
          original.trim(),
          (await noJS.locator("#result").innerText()).trim(),
        );
        assert(!original.includes("/v1/v1"));
        assert(!original.includes("undefined"));
        assert(original.includes("api.modbapi.com"));
        for (const platform of ["macOS", "Windows", "Linux"])
          await p.selectOption("#system", platform);
        await p.locator("#copy").focus();
        await p.keyboard.press("Enter");
        assert.match(await text("#copy"), /手动/);
        const [download] = await Promise.all([
          p.waitForEvent("download"),
          p.click("#save"),
        ]);
        assert.equal(fs.readFileSync(await download.path(), "utf8"), original);
      }
    }
    assert.equal(titles.size, 21);
    assert.deepEqual(broken, []);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log(
      "21 local pages: mobile, JS disabled, copy fallback, downloads OK",
    );
    await p.setViewportSize({ width: 1280, height: 900 });
    await go("/setup/");
    await screenshot("setup");
    await p.fill("input", "codex");
    assert.equal(await p.locator("[data-type]:visible").count(), 1);
    await go(
      "/setup/?utm_source=juejin&utm_medium=social&utm_campaign=ai-model-guide",
    );
    assert.equal(
      (await href(main)).search,
      "?utm_source=juejin&utm_medium=social&utm_campaign=ai-model-guide&utm_content=setup&utm_term=setup",
    );
    const github =
      "utm_source=github&utm_medium=referral&utm_campaign=ai-model-guide&utm_content=claude-opus-5-6&utm_term=markdown";
    const social = github
      .replace("github", "juejin")
      .replace("referral", "social");
    for (const tags of [github, social]) {
      await go("/setup/?" + tags + "&ignored=private");
      await p.click("[data-type]");
      assert.equal((await href(main)).search.slice(1), tags);
    }
    await go(coding + "clients/claude-code/");
    assert.equal(
      (await href(main)).search,
      "?utm_source=kit&utm_medium=referral&utm_campaign=ai-coding-api-guide&utm_content=claude-code&utm_term=setup",
    );
    await screenshot("claude");
    for (const bad of [
      "utm_source=github&utm_medium=social",
      "utm_source=github&utm_campaign=sk-test-example",
      "utm_source=github&utm_content=test%40example.org",
      "utm_source=github&utm_source=guide",
    ]) {
      await go("/?" + bad);
      assert.equal((await href(main)).searchParams.get("utm_source"), "kit");
    }
    await p.goto(root + "/", { referer: "https://www.google.com/" });
    assert.equal((await href(main)).searchParams.get("utm_medium"), "organic");
    await go(error);
    await ctx.setOffline(true);
    const before = requests.length;
    const fixtures = [
      "400",
      "401",
      "403",
      "404",
      "413",
      "422",
      "429",
      "500",
      "502",
      "503",
      "504",
    ].map((code) => ["HTTP/2 " + code, code]);
    fixtures.push(
      ["maximum context length", "上下文过长"],
      ["unsupported_parameter", "参数不支持"],
      ["invalid_json", "无效 JSON"],
      ["SSE interrupted", "SSE 中断"],
      ["no reason", "不确定"],
    );
    for (const [input, reason] of fixtures) {
      const fragment =
        input +
        '\nAuthorization: Bearer sk-syntheticONLY\nemail: syntheticONLY@example.org\n<img src="https://invalid.example/syntheticONLY">';
      await p.locator("#fragment").evaluate((el, data) => {
        const cd = new DataTransfer();
        cd.setData("text/plain", data);
        el.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: cd,
            bubbles: true,
            cancelable: true,
          }),
        );
      }, fragment);
      assert((await text("#headline")).startsWith(reason));
      assert.equal(await p.inputValue("#fragment"), "");
      assert(
        ![p.url(), await p.content(), ...logs]
          .join("")
          .includes("syntheticONLY"),
      );
      assert((await text("#output")).length > 10);
    }
    await p.click("#clear");
    assert.match(await text("#headline"), /不确定/);
    assert.equal(await text("#tip"), "");
    assert.equal(requests.length, before);
    await ctx.setOffline(false);
    await p.selectOption("select >> nth=0", "429");
    await screenshot("diagnosis");
    console.log("UTM, 16 diagnosis cases, offline privacy OK");
    for (const path of [cost, cost + "monthly/", switching]) {
      await go(path);
      await p.fill("#bIn", "4");
      await p.fill("#bOut", "20");
      assert.match(
        await text("#result"),
        /\$90\.00[\s\S]*\$180\.00[\s\S]*节省 \$90\.00 · 50%/,
      );
      if (path === switching) {
        await p.fill("#migration", "180");
        assert.match(await text("#result"), /回本约 2 个月/);
        await screenshot("switching");
      }
      if (path.includes("monthly"))
        assert.match(await text("#result"), /103\.50/);
      await p.fill("#fx", "7");
      await p.click("#share");
      const field = await p.inputValue("#link");
      assert(!field.includes("utm") && field.includes("bOut=20"));
      await p.goto(root + "/");
      await p.goto(field);
      assert.match(await text("#result"), /630.00 CNY/);
      for (const invalid of ["", "-1", "1e30", "0.3", "100000001"]) {
        await p.fill("#count", invalid);
        assert(await p.isDisabled("#share"));
      }
      await p.fill("#count", "10000");
      await p.fill("#aIn", "");
      assert(await p.isDisabled("#share"));
      await p.fill("#aIn", "2");
      await p.fill("#bIn", "0");
      await p.fill("#bOut", "0");
      assert.match(await text("#result"), /基准为零/);
      await p.selectOption("#unit", "3");
      assert.match(await text("#result"), /400\.00/);
      await p.click("button[type=reset]");
      assert.equal(await p.inputValue("#unit"), "0");
      await p.selectOption("#a", "claude-sonnet-5-6");
      assert.equal(await p.inputValue("#aIn"), "2");
      await p.click("#refresh");
      await p.waitForSelector("#refresh:enabled");
      assert.match(await text("#update"), /2026-12-23/);
    }
    await go(cost + "#unit=0&count=999999999&name=secret");
    assert.equal(await p.inputValue("#count"), "10000");
    await go(coding + "clients/n8n/");
    await p.selectOption("#protocol", "Responses");
    assert.equal(
      JSON.parse(await text("#result")).parameters.responsesApiEnabled,
      true,
    );
    await go(coding + "clients/lobechat/");
    assert(!(await text("#model")).includes("gpt-"));
    await go(tracker);
    assert.match(await text("#output"), /2026-12-13[\s\S]*450 USD/);
    await p.selectOption("select", "claude-sonnet-5-6");
    assert.match(await text("#output"), /缺报价[\s\S]*90 USD/);
    await ctx.route("https://guide.modbapi.com/**", (route) =>
      route.fulfill({
        json: { snapshot: "2026-12-24", items: [{ id: "broken" }] },
      }),
    );
    await p.click("#refresh");
    await p.waitForSelector("#refresh:enabled");
    assert.match(await text("#status"), /失败.*2026-12-23/);
    await go(generator);
    await p.fill("textarea", `'\"\\中文\n$foo \\n`);
    for (const [protocol, route] of [
      ["Chat Completions", "chat/completions"],
      ["Responses", "responses"],
      ["Messages", "messages"],
    ]) {
      await p.selectOption("select >> nth=1", protocol);
      for (const lang of ["Python", "Node.js", "PHP", "Go"]) {
        await p.selectOption("select >> nth=0", lang);
        const src = await text("#output");
        assert(src.includes("https://api.modbapi.com/v1/" + route));
        assert(src.includes("MODB_API_KEY"));
        assert.equal(
          src.includes("anthropic-version"),
          protocol === "Messages",
        );
        assert.equal(src.includes("max_tokens"), protocol === "Messages");
        if (process.env.KIT_CODE)
          fs.writeFileSync(`${process.env.KIT_CODE}/${lang}-${protocol}`, src);
      }
    }
    await p.click("button[type=reset]");
    await p.waitForFunction(() =>
      document
        .querySelector("#output")
        .textContent.includes("chat/completions"),
    );
    assert.equal(await p.inputValue("#model"), "gpt-6.3-astra");
    assert.deepEqual(errors, []);
    assert.deepEqual(broken, []);
    console.log("Costs, history, sharing, invalid updates, 12 code samples OK");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
