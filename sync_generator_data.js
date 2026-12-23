#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

const generatorRoot = __dirname;
const projectRoot = path.resolve(
	process.argv[2] || process.env.GRANDE_MATCH_PROJECT_ROOT || "/Users/furkangorener/grande-blast"
);

const tilesSourceDir = path.join(projectRoot, "game/assets/images/tiles");
const obstaclesPath = path.join(projectRoot, "data/obstacles.json");
const tilesTargetDir = path.join(generatorRoot, "assets/tiles");
const obstaclesTargetDir = path.join(generatorRoot, "assets/obstacles");
const dataTargetDir = path.join(generatorRoot, "data");
const dataTargetPath = path.join(dataTargetDir, "game_data.js");

const mainTileIds = ["blue", "green", "red", "yellow", "pink"];
const specialTileIds = [
	"comp_rocket_horizontal",
	"comp_rocket_vertical",
	"comp_bomb",
	"comp_lightball",
	"comp_lightball_blue",
	"comp_lightball_green",
	"comp_lightball_red",
	"comp_lightball_yellow",
	"comp_lightball_pink"
];

main();

function main() {
	ensureDir(tilesTargetDir);
	ensureDir(obstaclesTargetDir);
	ensureDir(dataTargetDir);

	const mainTiles = mainTileIds.map((tileId) => copyTile(tileId, `main_${tileId}.png`));
	const specialTiles = specialTileIds.map((tileId) => copyTile(tileId, `${tileId}.png`));
	const obstacles = buildObstacles();
	const payload = {
		game_name: "Grand Blast",
		generated_at: new Date().toISOString(),
		main_tiles: mainTiles,
		special_tiles: specialTiles,
		obstacles
	};

	fs.writeFileSync(
		dataTargetPath,
		`window.GRANDE_MATCH_GENERATOR_DATA = ${JSON.stringify(payload, null, "\t")};\n`,
		"utf8"
	);
	console.log(`Generator data synced: ${dataTargetPath}`);
	console.log(`Tiles: ${mainTiles.length + specialTiles.length}, Obstacles: ${obstacles.length}`);
}

function copyTile(tileId, fileName) {
	const sourcePath = path.join(tilesSourceDir, fileName);
	const targetPath = path.join(tilesTargetDir, fileName);
	copyFileIfExists(sourcePath, targetPath);
	return {
		id: tileId,
		label: toTitle(tileId.replace(/^comp_/, "").replace(/^main_/, "")),
		img: `assets/tiles/${fileName}`
	};
}

function buildObstacles() {
	const definitions = readJson(obstaclesPath);
	const entries = Object.entries(definitions);
	return entries
		.filter(([, definition]) => definition && typeof definition === "object")
		.filter(([obstacleId, definition]) => !isAliasDefinition(obstacleId, definition, entries))
		.map(([obstacleId, definition]) => {
			const iconResourcePath = String(
				definition.generator_icon || definition.icon || ""
			);
			const iconSourcePath = resourcePathToFilePath(iconResourcePath);
			const storageType = String(definition.storage_type || obstacleId);
			const iconRelativePath = copyObstacleIcon(obstacleId, iconSourcePath, storageType);
			const triggerOutput = buildTriggerOutput(obstacleId, definition.trigger_output);
			return {
				id: obstacleId,
				label: toTitle(obstacleId),
				img: iconRelativePath,
				...(definition.generator_icon && definition.icon ? {
					goal_img: copyObstacleIcon(obstacleId, resourcePathToFilePath(String(definition.icon)), storageType)
				} : {}),
				storage_type: storageType,
				health: Number(definition.health || 1),
				...(definition.goal_amount ? { goal_amount: Number(definition.goal_amount) } : {}),
				falls_with_gravity: Boolean(definition.falls_with_gravity),
				blocks_tile: definition.blocks_tile !== false,
				...(definition.blocks_gravity ? { blocks_gravity: true } : {}),
				...(definition.counts_as_goal === false ? { counts_as_goal: false } : {}),
				damageable: definition.damageable !== false,
				collects_on_bottom: Boolean(definition.collects_on_bottom),
				spawns_from_refill: Boolean(definition.spawns_from_refill),
				spreads_each_move: Boolean(definition.spreads_each_move),
				refill_spawn_weight: Number(definition.refill_spawn_weight || 0),
				multi_cell: Boolean(definition.multi_cell),
				...(definition.color ? { color: String(definition.color) } : {}),
				...(triggerOutput ? { trigger_output: triggerOutput } : {})
			};
		});
}

function buildTriggerOutput(obstacleId, triggerOutput) {
	if (!triggerOutput || typeof triggerOutput !== "object") return null;
	const target = String(triggerOutput.target || "").trim().toLowerCase();
	const iconResourcePath = String(triggerOutput.icon || "");
	if (!target || !iconResourcePath) return null;
	const iconSourcePath = resourcePathToFilePath(iconResourcePath);
	const iconRelativePath = copyObstacleIcon(obstacleId, iconSourcePath);
	return {
		target,
		label: toTitle(target),
		img: iconRelativePath
	};
}

function isAliasDefinition(obstacleId, definition, entries) {
	if (obstacleId === "baloon") return false;
	const storageType = String(definition.storage_type || obstacleId);
	if (storageType !== obstacleId) return false;
	return entries.some(([otherId, otherDefinition]) =>
		otherId !== obstacleId &&
		otherId.startsWith(`${obstacleId}_`) &&
		otherDefinition &&
		String(otherDefinition.storage_type || otherId) === storageType
	);
}

function copyObstacleIcon(obstacleId, iconSourcePath, storageType = "") {
	const fileName = path.basename(iconSourcePath || `${obstacleId}.png`);
	const folderName = (storageType || obstacleId).replace(/_\d+$/, "");
	const relativePath = `assets/obstacles/${folderName}/${fileName}`;
	const targetPath = path.join(generatorRoot, relativePath);
	copyFileIfExists(iconSourcePath, targetPath);
	return relativePath;
}

function resourcePathToFilePath(resourcePath) {
	if (!resourcePath.startsWith("res://")) return resourcePath;
	return path.join(projectRoot, resourcePath.replace("res://", ""));
}

function readJson(filePath) {
	if (!fs.existsSync(filePath)) {
		throw new Error(`Missing JSON file: ${filePath}`);
	}
	return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function copyFileIfExists(sourcePath, targetPath) {
	if (!sourcePath || !fs.existsSync(sourcePath)) {
		console.warn(`Missing asset: ${sourcePath}`);
		return;
	}
	ensureDir(path.dirname(targetPath));
	// macOS usually uses a case-insensitive filesystem. Normalize an existing
	// case-only filename before copying so generated paths also work on
	// case-sensitive systems and in static hosting.
	ensureExactFilename(targetPath);
	fs.copyFileSync(sourcePath, targetPath);
}

function ensureExactFilename(targetPath) {
	const directory = path.dirname(targetPath);
	const desiredName = path.basename(targetPath);
	if (!fs.existsSync(directory)) return;
	const actualName = fs.readdirSync(directory).find((name) =>
		name !== desiredName && name.toLowerCase() === desiredName.toLowerCase()
	);
	if (!actualName) return;
	const currentPath = path.join(directory, actualName);
	const temporaryPath = path.join(directory, `.${actualName}.case-${process.pid}`);
	fs.renameSync(currentPath, temporaryPath);
	fs.renameSync(temporaryPath, targetPath);
}

function ensureDir(dirPath) {
	fs.mkdirSync(dirPath, { recursive: true });
}

function toTitle(value) {
	return String(value)
		.replace(/^comp_/, "")
		.replace(/_/g, " ")
		.replace(/\b\w/g, (letter) => letter.toUpperCase());
}
