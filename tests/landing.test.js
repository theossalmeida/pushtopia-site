import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("../script.js", import.meta.url), "utf8");

function element(dataset = {}) {
  const attributes = new Map();
  const listeners = new Map();
  const classes = new Set();
  const styles = new Map();
  return {
    dataset,
    attributes,
    classes,
    styles,
    classList: { toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); } },
    style: { setProperty(name, value) { styles.set(name, value); } },
    setAttribute(name, value) { attributes.set(name, value); },
    addEventListener(name, listener) { listeners.set(name, listener); },
    click() {
      let prevented = false;
      listeners.get("click")?.({ preventDefault() { prevented = true; } });
      return prevented;
    }
  };
}

function render(config = {}) {
  const selectors = [
    "[data-beta-link]", "[data-login-link]", "[data-beta-status]", "[data-beta-copy]",
    "[data-login-copy]", "[data-pet-sprite]", "[data-pet-label]", "[data-mood]",
    ...["satiety", "health", "happy"].flatMap((key) => [`[data-stat="${key}"]`, `[data-bar="${key}"]`])
  ];
  const elements = new Map(selectors.map((selector) => [selector, element()]));
  const pets = ["dog", "cat", "shark", "eagle"].map((pet) => element({ pet }));
  const names = [element(), element()];
  const document = {
    querySelector(selector) { return elements.get(selector); },
    querySelectorAll(selector) {
      if (selector === "[data-pet]") return pets;
      if (selector === "[data-selected-name]") return names;
      return elements.has(selector) ? [elements.get(selector)] : [];
    }
  };
  runInNewContext(script, { window: { PUSHTOPIA_CONFIG: config }, document });
  return { elements, pets, names };
}

test("unconfigured links remain disabled", () => {
  const { elements } = render();
  for (const selector of ["[data-beta-link]", "[data-login-link]"]) {
    const link = elements.get(selector);
    assert.equal(link.attributes.get("aria-disabled"), "true");
    assert.equal(link.click(), true);
  }
});

test("configured links show their available states", () => {
  const { elements } = render({ betaDownloadUrl: " https://example.com/beta ", loginUrl: "https://example.com/login" });
  const beta = elements.get("[data-beta-link]");
  assert.equal(beta.href, "https://example.com/beta");
  assert.equal(beta.rel, "noopener noreferrer");
  assert.equal(beta.target, "_blank");
  assert.match(elements.get("[data-beta-status]").textContent, /ready/);
  assert.equal(elements.get("[data-login-link]").href, "https://example.com/login");
});

test("selecting a pet updates its sprite, name and selection", () => {
  const { elements, pets, names } = render();
  pets[2].click();
  assert.equal(elements.get("[data-pet-sprite]").src, "assets/sprites/shark/neutral.png");
  assert.equal(elements.get("[data-pet-label]").textContent, "shark");
  assert.equal(elements.get('[data-bar="health"]').styles.get("--value"), "80%");
  assert.ok(pets[2].classes.has("selected"));
  assert.ok(names.every((name) => name.textContent === "Haze"));
  pets[1].click();
  assert.equal(pets[2].classes.has("selected"), false);
  assert.ok(pets[1].classes.has("selected"));
});
