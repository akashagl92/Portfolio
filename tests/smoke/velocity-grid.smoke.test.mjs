import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const {
  formatVelocityYearRange,
  computeYearLabelPlacement,
  computeMonthLabelPlacement,
  updateVelocityHeaderTitle,
} = require(path.join(ROOT, "app.js"));

function simulateRollingWindowTransitions(today) {
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const originStartDate = new Date(2025, 6, 27);
  originStartDate.setHours(0, 0, 0, 0);

  const horizonDate = new Date(yesterday);
  horizonDate.setDate(horizonDate.getDate() + (6 - horizonDate.getDay()));

  let totalChronoWeeks = 0;
  const chronoIter = new Date(originStartDate);
  while (chronoIter <= horizonDate) {
    totalChronoWeeks++;
    chronoIter.setDate(chronoIter.getDate() + 7);
  }

  const finalStartDate = new Date(originStartDate);
  let finalTotalWeeks = totalChronoWeeks;
  const maxCapacity = 58;

  if (totalChronoWeeks > maxCapacity) {
    const weeksToSunset = totalChronoWeeks - maxCapacity;
    finalStartDate.setDate(finalStartDate.getDate() + weeksToSunset * 7);
    finalTotalWeeks = maxCapacity;
  }

  const currentDate = new Date(finalStartDate);
  let weekIndex = 0;
  let lastTrackedMonth = -1;
  const monthTransitions = [];

  while (currentDate <= horizonDate) {
    let weekMonthStart = -1;
    let weekYearStart = -1;
    for (let i = 0; i < 7; i++) {
      const checkDate = new Date(currentDate);
      checkDate.setDate(checkDate.getDate() + i);
      if (checkDate.getDate() === 1) {
        weekMonthStart = checkDate.getMonth();
        weekYearStart = checkDate.getFullYear();
        break;
      }
    }

    if (weekMonthStart !== -1) {
      if (weekMonthStart !== lastTrackedMonth) {
        monthTransitions.push({ weekIndex, month: weekMonthStart, year: weekYearStart });
        lastTrackedMonth = weekMonthStart;
      }
    } else if (weekIndex === 0) {
      monthTransitions.push({ weekIndex, month: currentDate.getMonth(), year: currentDate.getFullYear() });
      lastTrackedMonth = currentDate.getMonth();
    }

    currentDate.setDate(currentDate.getDate() + 7);
    weekIndex++;
  }

  return { monthTransitions, finalTotalWeeks };
}

test("formatVelocityYearRange handles single, spanning, and empty year arrays", () => {
  assert.equal(formatVelocityYearRange([2025]), "2025");
  assert.equal(formatVelocityYearRange([2025, 2025, 2026]), "2025-2026");
  assert.equal(formatVelocityYearRange([2025, 2026, 2027]), "2025-2027");
  assert.equal(formatVelocityYearRange([2026, 2027]), "2026-2027");
  assert.equal(formatVelocityYearRange([2026, 2027, 2028]), "2026-2028");
  assert.equal(formatVelocityYearRange([2027, 2028]), "2027-2028");
  assert.equal(formatVelocityYearRange([]), "");
});

test("computeYearLabelPlacement clamps spans inside totalWeeks and right-aligns overflow", () => {
  assert.deepEqual(computeYearLabelPlacement(5, 58), {
    gridColumn: "6 / span 4",
    textAlign: "left",
  });
  assert.deepEqual(computeYearLabelPlacement(54, 58), {
    gridColumn: "55 / span 4",
    textAlign: "left",
  });
  assert.deepEqual(computeYearLabelPlacement(57, 58), {
    gridColumn: "55 / span 4",
    textAlign: "right",
  });
  assert.deepEqual(computeYearLabelPlacement(56, 58), {
    gridColumn: "55 / span 4",
    textAlign: "right",
  });
  assert.deepEqual(computeYearLabelPlacement(1, 2), {
    gridColumn: "1 / span 2",
    textAlign: "right",
  });
});

test("updateVelocityHeaderTitle updates year range idempotently and preserves suffix", () => {
  const standardEl = { textContent: "2025-2026 ENGINEERING VELOCITY" };
  const standardRoot = {
    querySelector(selector) {
      return selector === ".tech-velocity .viz-header > span" ? standardEl : null;
    },
  };
  updateVelocityHeaderTitle("2025-2027", standardRoot);
  assert.equal(standardEl.textContent, "2025-2027 ENGINEERING VELOCITY");
  updateVelocityHeaderTitle("2026-2027", standardRoot);
  assert.equal(standardEl.textContent, "2026-2027 ENGINEERING VELOCITY");

  const buildingEl = { textContent: "2025-2026 BUILDING VELOCITY" };
  const buildingRoot = {
    querySelector(selector) {
      return selector === ".tech-velocity .viz-header > span" ? buildingEl : null;
    },
  };
  updateVelocityHeaderTitle("2025-2027", buildingRoot);
  assert.equal(buildingEl.textContent, "2025-2027 BUILDING VELOCITY");
});

test("rolling 58-week window updates year range and clamps trailing year label across transitions", () => {
  const jan2027 = simulateRollingWindowTransitions(new Date(2027, 0, 1));
  assert.deepEqual(
    [...new Set(jan2027.monthTransitions.map((t) => t.year))].sort((a, b) => a - b),
    [2025, 2026, 2027]
  );
  assert.equal(
    formatVelocityYearRange(jan2027.monthTransitions.map((t) => t.year)),
    "2025-2027"
  );
  const transition2027 = jan2027.monthTransitions.find((t) => t.year === 2027);
  assert.ok(transition2027, "expected 2027 transition");
  assert.deepEqual(
    computeYearLabelPlacement(transition2027.weekIndex, jan2027.finalTotalWeeks, 4),
    { gridColumn: "55 / span 4", textAlign: "right" }
  );

  const feb2027 = simulateRollingWindowTransitions(new Date(2027, 1, 15));
  assert.deepEqual(
    [...new Set(feb2027.monthTransitions.map((t) => t.year))].sort((a, b) => a - b),
    [2026, 2027]
  );
  assert.equal(
    formatVelocityYearRange(feb2027.monthTransitions.map((t) => t.year)),
    "2026-2027"
  );

  const jan2028 = simulateRollingWindowTransitions(new Date(2028, 0, 1));
  assert.deepEqual(
    [...new Set(jan2028.monthTransitions.map((t) => t.year))].sort((a, b) => a - b),
    [2026, 2027, 2028]
  );
  assert.equal(
    formatVelocityYearRange(jan2028.monthTransitions.map((t) => t.year)),
    "2026-2028"
  );

  const feb2028 = simulateRollingWindowTransitions(new Date(2028, 1, 15));
  assert.deepEqual(
    [...new Set(feb2028.monthTransitions.map((t) => t.year))].sort((a, b) => a - b),
    [2027, 2028]
  );
  assert.equal(
    formatVelocityYearRange(feb2028.monthTransitions.map((t) => t.year)),
    "2027-2028"
  );
});

test("style.css prevents wrapping on calendar year labels", () => {
  const css = fs.readFileSync(path.join(ROOT, "style.css"), "utf8");
  const match = css.match(/\.calendar-label-year\s*\{[^}]*\}/);
  assert.ok(match, ".calendar-label-year rule is missing in style.css");
  assert.match(match[0], /white-space:\s*nowrap/);
});

test("style.css locks calendar grid, months, and years to identical fluid tracks", () => {
  const css = fs.readFileSync(path.join(ROOT, "style.css"), "utf8");
  assert.match(
    css,
    /\.hero-calendar \.calendar-months,\s*\.hero-calendar \.calendar-grid,\s*\.hero-calendar \.calendar-years\s*\{[^}]*grid-template-columns:\s*repeat\(var\(--total-weeks,\s*58\),\s*minmax\(0,\s*1fr\)\)/
  );
  const dayRule = css.match(/\.hero-calendar \.calendar-day\s*\{[^}]*\}/);
  assert.ok(dayRule, ".hero-calendar .calendar-day base rule is missing");
  assert.match(dayRule[0], /width:\s*100%/);
  assert.match(dayRule[0], /aspect-ratio:\s*1\s*\/\s*1/);

  const tabletBlock = css.match(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*?@media\s*\(max-width:\s*500px\)/);
  assert.ok(tabletBlock, "tablet @media (max-width: 768px) block not found");
  assert.doesNotMatch(
    tabletBlock[0],
    /\.hero-calendar \.calendar-day\s*\{[^}]*width:\s*12px/
  );
  assert.doesNotMatch(
    tabletBlock[0],
    /\.hero-calendar \.calendar-months\s*\{[^}]*column-gap:\s*1px/
  );
  assert.match(
    css,
    /\.hero-calendar \.calendar-months\s*\{[^}]*margin-left:\s*0/
  );
  assert.match(
    css,
    /\.hero-calendar \.calendar-days\s*\{[^}]*grid-template-rows:\s*repeat\(7,\s*minmax\(0,\s*1fr\)\)/
  );
});

test("computeMonthLabelPlacement omits narrow leading/trailing stub months to prevent overlap", () => {
  assert.equal(computeMonthLabelPlacement(0, 15, 0, 1), null);
  assert.equal(computeMonthLabelPlacement(0, 15, 0, 2), null);
  assert.equal(computeMonthLabelPlacement(14, 15, 57, 1), null);
  assert.equal(computeMonthLabelPlacement(14, 15, 56, 2), null);

  assert.deepEqual(computeMonthLabelPlacement(0, 15, 0, 3), {
    gridColumn: "1 / span 3",
    textAlign: "left",
  });
  assert.deepEqual(computeMonthLabelPlacement(14, 15, 55, 3), {
    gridColumn: "56 / span 3",
    textAlign: "center",
  });
  assert.deepEqual(computeMonthLabelPlacement(1, 15, 1, 4), {
    gridColumn: "2 / span 4",
    textAlign: "center",
  });
  assert.deepEqual(computeMonthLabelPlacement(0, 1, 0, 1), {
    gridColumn: "1 / span 1",
    textAlign: "left",
  });
});
