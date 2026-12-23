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
	const item = run('getObstacleDefinition("juke_box")');
	assert.equal(item.label, "Jukebox 2x2");
	assert.equal(item.health, 3);
	assert.ok(fs.existsSync(path.join(root, item.img)));
	run('buildObstacleTools(); state.selectedTool = "obstacle:juke_box"; applyTool(8,8);');
	assert.match(elements.get("obstacleToolList").innerHTML, /Jukebox 2x2/);
	assert.equal(run("Object.keys(state.obstacles).length"), 0);
	run("applyTool(2,2); applyTool(2,3); applyTool(2,4);");
	assert.equal(run("Object.keys(state.obstacles).length"), 8);
	assert.equal(run("buildGoals()[0].target"), "juke_box");
	assert.equal(run("buildGoals()[0].amount"), 2);
	assert.match(run("renderCellContent(2,2)"), /jukebox_3hp.png/);
	run("const exported = buildLevelJson(); jsonOutput.value = JSON.stringify(exported); importJson();");
	assert.equal(run("exported.obstacles.length"), 2);
	assert.ok(run('exported.obstacles.every(o => o.type === "juke_box" && o.cells.length === 4)'));
	assert.ok(run("JSON.stringify(buildLevelJson().obstacles) === JSON.stringify(exported.obstacles)"));
	run('state.selectedTool = "erase"; applyTool(3,3);');
	assert.equal(run("Object.keys(state.obstacles).length"), 4);
	assert.equal(run("buildGoals()[0].amount"), 1);
	console.log("Jukebox PASS", useCatalog ? "catalog" : "fallback");
}
