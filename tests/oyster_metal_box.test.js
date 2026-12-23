const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const inline = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
	.map((match) => match[1]).find((source) => source.includes("const GAME_DATA"));
assert.ok(inline);

for (const useCatalog of [true, false]) {
	const elements = new Map();
	const context = vm.createContext({
		window: {},
		document: {
			getElementById(id) {
				if (!elements.has(id)) elements.set(id, { value: "20", innerHTML: "" });
				return elements.get(id);
			},
			querySelectorAll() { return []; }
		}
	});
	if (useCatalog) vm.runInContext(fs.readFileSync(path.join(root, "data/game_data.js"), "utf8"), context);
	vm.runInContext(inline.replace(/\n\s*init\(\);/, ""), context);
	vm.runInContext("render = () => syncObstacleGoals(); readGoalRows = () => {}; resetBoard(9, 9);", context);
	const run = (source) => vm.runInContext(source, context);
	run("buildObstacleTools()");
	for (const [id, label, health, falls, row] of [
		["oyster", "İstiridye", 2, true, 2],
		["metal_box", "Metal Kutu", 1, false, 4]
	]) {
		const def = run(`getObstacleDefinition("${id}")`);
		assert.equal(def.label, label);
		assert.equal(def.health, health);
		assert.equal(def.falls_with_gravity, falls);
		assert.equal(def.spawns_from_refill, falls);
		assert.ok(!def.multi_cell && def.blocks_tile);
		assert.ok(fs.existsSync(path.join(root, def.img)));
		assert.ok(elements.get("obstacleToolList").innerHTML.includes(label + " ekle"));
		assert.ok(run(`goalItems().some(g => g.id === "${id}")`));
		run(`state.selectedTool = "obstacle:${id}"; applyTool(${row}, 2); applyTool(${row}, 3);`);
		assert.ok(run(`renderCellContent(${row}, 2)`).includes(def.img));
		assert.equal(run(`buildGoals().find(g => g.target === "${id}").amount`), 2);
	}
	run('state.goals.find(g => g.target === "oyster").amount = 5; state.autoGoalTargets.delete("oyster"); const exported = buildLevelJson(); jsonOutput.value = JSON.stringify(exported); resetBoard(9, 9); importJson();');
	for (const [id, row, count] of [["oyster",2,5],["metal_box",4,2]]) {
		assert.equal(run(`exported.obstacles.filter(o => o.type === "${id}" && o.cells.length === 1).length`),2);
		assert.equal(run(`buildGoals().find(g => g.target === "${id}").amount`),count);
		assert.equal(run(`state.obstacles["2,${row}"]`), id);
	}
	console.log("PASS", useCatalog ? "catalog" : "fallback");
}
