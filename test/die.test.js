// The die's geometry and physics, without a browser.
const test = require("node:test");
const assert = require("node:assert/strict");
const die = require("../js/die.js");
const QUESTIONS = require("../js/questions.js");

const categories = QUESTIONS.map((q) => q.category);

test("twelve five-sided faces, and twenty corners", () => {
  assert.equal(die.F.length, 12);
  assert.equal(die.V.length, 20);
  for (const face of die.F) assert.equal(face.ids.length, 5);
});

test("every roll comes to rest flat, with the chosen face up", () => {
  for (let i = 0; i < 60; i++) {
    const face = i % 12;
    const roll = die.planRoll();
    assert.ok(roll, "found a roll");
    assert.ok(roll.T > 1.5 && roll.T < 3.3, "took " + roll.T + "s");

    const angleAt = (a, yaw) => die.app(die.mul(die.Rz(yaw), die.mul(die.Rx(a), die.upright(face))), die.F[face].n)[2];
    assert.ok(angleAt(roll.end, roll.yaw[roll.yaw.length - 1]) > 0.9999, "chosen face is on top");
    assert.ok(angleAt(roll.A[0], roll.yaw[0]) < 0, "chosen face starts hidden");
    // No visible snap when the last step settles exactly flat.
    assert.ok(Math.abs(roll.A[roll.A.length - 1] - roll.end) < 0.04);
  }
});

test("today's category is always on the winning face", () => {
  const lists = [categories, ["A"], ["A", "B", "C"], Array.from({ length: 30 }, (_, i) => "K" + i)];
  for (const names of lists) {
    for (const today of new Set(names)) {
      const { faces, at } = die.dealFaces(names, today);
      assert.equal(faces.length, 12);
      assert.equal(faces[at], today);
      assert.ok(faces.every(Boolean), "no blank faces");
    }
  }
});

test("the twelve built-in categories get one face each", () => {
  assert.equal(new Set(categories).size, 12);
  assert.equal(new Set(die.dealFaces(categories, categories[0]).faces).size, 12);
});

test("labels break into short lines", () => {
  assert.deepEqual(die.wrapLabel("Relationships & Love"), ["Relationships", "&\u00a0Love"]);
  assert.deepEqual(die.wrapLabel("The Past"), ["The Past"]);
  assert.deepEqual(die.wrapLabel("Things I never said"), ["Things I", "never said"]);
});
