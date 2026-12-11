"use strict";

const DEFAULTS = Object.freeze({
  font: false,
  spacing: false,
  bionic: false,
  tint: "none"
});

const VALID_TINTS = new Set(["none", "cream", "yellow", "blue"]);

const statusEl = document.getElementById("status");

function setStatus(text) {
  if (statusEl) {
    statusEl.textContent = text;
  }
}

function sanitizeSettings(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const tint = typeof source.tint === "string" && VALID_TINTS.has(source.tint)
    ? source.tint
    : DEFAULTS.tint;

  return {
    font: Boolean(source.font),
    spacing: Boolean(source.spacing),
    bionic: Boolean(source.bionic),
    tint
  };
}

function readForm() {
  const checkedTint = document.querySelector('input[name="tint"]:checked');
  return sanitizeSettings({
    font: document.getElementById("font").checked,
    spacing: document.getElementById("spacing").checked,
    bionic: document.getElementById("bionic").checked,
    tint: checkedTint ? checkedTint.value : DEFAULTS.tint
  });
}

function writeForm(settings) {
  const safe = sanitizeSettings(settings);
  document.getElementById("font").checked = safe.font;
  document.getElementById("spacing").checked = safe.spacing;
  document.getElementById("bionic").checked = safe.bionic;

  document.querySelectorAll('input[name="tint"]').forEach((radio) => {
    radio.checked = radio.value === safe.tint;
  });
}

async function sendToActiveTab(settings) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id === undefined) {
    throw new Error("No active tab");
  }
  await chrome.tabs.sendMessage(tab.id, { type: "DX_APPLY", settings });
}

async function saveAndApply(settings) {
  const safe = sanitizeSettings(settings);

  try {
    await chrome.storage.sync.set({ settings: safe });
  } catch (err) {
    console.error("DyslexEase: could not save settings", err);
    setStatus("Could not save settings. Check the popup console.");
    return false;
  }

  try {
    await sendToActiveTab(safe);
    setStatus("Applied to this page.");
  } catch {
    setStatus("Saved. Reload this tab (or open a regular webpage) to apply.");
  }

  return true;
}

async function handleInputChange() {
  await saveAndApply(readForm());
}

async function handleReset() {
  writeForm(DEFAULTS);
  const saved = await saveAndApply(DEFAULTS);
  if (saved) {
    setStatus("Reset to defaults.");
  }
}

async function loadAndPopulate() {
  try {
    const data = await chrome.storage.sync.get("settings");
    writeForm(sanitizeSettings(data.settings));
  } catch (err) {
    console.error("DyslexEase: could not load settings", err);
    writeForm(DEFAULTS);
    setStatus("Could not load saved settings. Using defaults.");
  }
}

function attachListeners() {
  document.querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", handleInputChange);
  });

  const resetBtn = document.getElementById("reset");
  if (resetBtn) {
    resetBtn.addEventListener("click", handleReset);
  }
}

async function init() {
  attachListeners();
  await loadAndPopulate();
}

init();
