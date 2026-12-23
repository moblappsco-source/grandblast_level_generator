const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const inline = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
	.map((match) => match[1]).find((source) => source.includes("const GAME_DATA"));
assert.ok(inline);

function runTests(useCatalog) {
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
	const read = (expression) => vm.runInContext(expression, context);
	const run = (source) => vm.runInContext(source, context);
	assert.equal(read('getObstacleDefinition("cage").label'), "Kafes");
	assert.equal(read('getObstacleDefinition("cage").blocks_tile'), false);
	assert.equal(read('getObstacleDefinition("cage").blocks_gravity'), true);
	assert.equal(read('getObstacleDefinition("cage").counts_as_goal'), false);
	assert.equal(read('goalItems().some(item => item.id === "cage")'), false);
	run("buildObstacleTools();");
	assert.match(elements.get("obstacleToolList").innerHTML, /Kafes ekle/);
	assert.ok(fs.existsSync(path.join(root, read('getObstacleDefinition("cage").img'))));

	run('state.grid[2][2] = "blue"; state.selectedTool = "obstacle:cage"; applyTool(2, 2);');
	assert.equal(read('state.overlayObstacles["2,2"]'), "cage");
	assert.equal(read("state.grid[2][2]"), "blue");
	assert.equal(read("getAutomaticObstacleGoals().length"), 0);
	assert.equal(read("buildGoals().length"), 0);
	assert.match(read("renderCellContent(2, 2)"), /obstacle overlay-obstacle/);
	assert.match(read("renderCellContent(2, 2)"), /main_blue.png/);
	run("const exported = buildLevelJson();");
	assert.equal(read('exported.obstacles.find(item => item.type === "cage").cells[0].join(",")'), "2,2");
	assert.equal(read("exported.grid[2][2]"), "blue");
	run("jsonOutput.value = JSON.stringify(exported); importJson();");
	assert.equal(read('state.overlayObstacles["2,2"]'), "cage");
	assert.equal(read("state.grid[2][2]"), "blue");
	assert.equal(read("buildGoals().length"), 0);

	run('clearBoardContents(); state.selectedTool = "obstacle:box_2"; applyTool(3, 3); state.selectedTool = "obstacle:cage"; applyTool(3, 3);');
	assert.equal(read('state.obstacles["3,3"]'), "box_2");
	assert.equal(read('state.overlayObstacles["3,3"]'), "cage");
	assert.equal(read("buildGoals().length"), 1);
	assert.equal(read("buildGoals()[0].target"), "box_1");
	run("jsonOutput.value = JSON.stringify(buildLevelJson()); importJson();");
	assert.equal(read('state.obstacles["3,3"]'), "box_2");
	assert.equal(read('state.overlayObstacles["3,3"]'), "cage");
	run('state.selectedTool = "obstacle:bubble"; applyTool(3, 3);');
	assert.equal(read('state.overlayObstacles["3,3"]'), "cage", "A second overlay must not overwrite cage");
	run('state.selectedTool = "obstacle:cage"; applyTool(4, 4);');
	assert.equal(read("buildObstacles().filter(item => item.type === 'cage').length"), 2);
	run('state.selectedTool = "erase"; applyTool(4, 4);');
	assert.equal(read('state.overlayObstacles["4,4"]'), undefined);
	run('readGoals([{type:"obstacle", target:"cage", amount:10}]); normalizeGoalTargets();');
	assert.equal(read("buildGoals().length"), 0, "Imported cage goal must be rejected");
	run('clearBoardContents(); state.selectedTool = "obstacle:bubble"; applyTool(1, 1);');
	assert.equal(read('state.overlayObstacles["1,1"]'), "bubble");
	assert.equal(read("buildGoals()[0].target"), "bubble", "Bubble goal behavior must stay unchanged");
	console.log(`Cage placement, rendering, goals and JSON round-trip: PASS (${useCatalog ? "catalog" : "fallback"})`);
}

runTests(true);
runTests(false);

// Exercise sync output in memory without overwriting any generator assets.
const sync = vm.createContext({ require, __dirname: root, process, console });
const syncSource = fs.readFileSync(path.join(root, "sync_generator_data.js"), "utf8");
vm.runInContext(syncSource.replace(/^main\(\);$/m, ""), sync);
vm.runInContext('copyFileIfExists = () => {}; const cage = buildObstacles().find(item => item.id === "cage");', sync);
assert.equal(vm.runInContext("cage.counts_as_goal", sync), false);
assert.equal(vm.runInContext("cage.blocks_gravity", sync), true);
assert.equal(vm.runInContext("cage.blocks_tile", sync), false);
const asset = path.join(root, "assets/obstacles/cage/cage.png");
assert.deepEqual(fs.readFileSync(asset), fs.readFileSync("/Users/furkangorener/grande-blast/game/obstacles/cage/cage.png"));
console.log("Cage sync metadata and copied asset: PASS");
