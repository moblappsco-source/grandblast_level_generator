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
	assert.equal(run('getObstacleDefinition("instrument").label'), "Enstrüman");
	assert.equal(run('getObstacleDefinition("instrument").blocks_tile'), true);
	assert.equal(run('getObstacleDefinition("instrument").health'), 1);
	assert.equal(run('goalItems().some(item => item.id === "instrument")'), true);
	assert.ok(fs.existsSync(path.join(root, run('getObstacleDefinition("instrument").img'))));
	run("buildObstacleTools();");
	assert.match(elements.get("obstacleToolList").innerHTML, /Enstrüman ekle/);
	run('state.grid[2][2] = "blue"; state.selectedTool = "obstacle:instrument"; applyTool(2, 2); applyTool(2, 3);');
	assert.equal(run('state.obstacles["2,2"]'), "instrument");
	assert.equal(run("state.grid[2][2]"), "");
	assert.equal(run('state.overlayObstacles["2,2"]'), undefined);
	assert.equal(run("buildGoals()[0].target"), "instrument");
	assert.equal(run("buildGoals()[0].amount"), 2);
	assert.match(run("renderCellContent(2, 2)"), /assets\/obstacles\/instrument\/instrument.png/);
	run('state.goals[0].amount = 7; state.autoGoalTargets.delete("instrument"); syncObstacleGoals();');
	assert.equal(run("buildGoals()[0].amount"), 7, "Manual goal amounts remain editable");
	run('state.selectedTool = "obstacle:cage"; applyTool(2, 2);');
	assert.equal(run('state.obstacles["2,2"]'), "instrument");
	assert.equal(run('state.overlayObstacles["2,2"]'), "cage");
	assert.equal(run("buildGoals().length"), 1, "Covering cage does not introduce an extra goal");
	run("const exported = buildLevelJson(); jsonOutput.value = JSON.stringify(exported); importJson();");
	assert.equal(run('exported.obstacles.filter(item => item.type === "instrument").length'), 2);
	assert.equal(run('state.obstacles["2,2"]'), "instrument");
	assert.equal(run('state.obstacles["3,2"]'), "instrument");
	assert.equal(run('state.overlayObstacles["2,2"]'), "cage");
	assert.equal(run("buildGoals()[0].amount"), 7);
	run('state.selectedTool = "erase"; applyTool(2, 3);');
	assert.equal(run('state.obstacles["3,2"]'), undefined);
	assert.equal(run('state.obstacles["2,2"]'), "instrument");
	console.log(`Instrument tools, placement, goals and JSON round-trip: PASS (${useCatalog ? "catalog" : "fallback"})`);
}

const sync = vm.createContext({ require, __dirname: root, process, console });
vm.runInContext(fs.readFileSync(path.join(root, "sync_generator_data.js"), "utf8").replace(/^main\(\);$/m, ""), sync);
vm.runInContext('copyFileIfExists = () => {}; const instrument = buildObstacles().find(item => item.id === "instrument");', sync);
assert.equal(vm.runInContext("instrument.health", sync), 1);
assert.equal(vm.runInContext("instrument.falls_with_gravity", sync), true);
assert.equal(vm.runInContext("instrument.blocks_tile", sync), true);
assert.deepEqual(
	fs.readFileSync(path.join(root, "assets/obstacles/instrument/instrument.png")),
	fs.readFileSync("/Users/furkangorener/grande-blast/game/obstacles/instrument/instrument.png")
);
console.log("Instrument sync metadata and copied asset: PASS");
