import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import { parse } from "node-html-parser";

// Run the actual inline manager with Astro's define:vars supplied by the fixture.
const source = readFileSync(
	new URL("../src/components/features/MusicManager.astro", import.meta.url),
	"utf8",
);
const script = parse(source).querySelector("script[is\\:inline]").rawText;
const track = {
	name: "Default",
	url: "https://api.i-meto.com/meting/api?server=netease&type=url&id=1",
};
const list = () => Response.json([track]);

function player({ fetch = list, play = async () => {}, fallbackTracks } = {}) {
	const window = new EventTarget();
	const attempts = [];
	const audio = Object.assign(new EventTarget(), {
		style: {},
		play() {
			attempts.push(new URL(this.src).hostname);
			return play();
		},
		pause() {},
	});
	const config = {
		mode: "meting",
		meting: {
			api: "https://list.test/:type/:id",
			fallbackApis: ["https://backup.test/:type/:id"],
			albumFallbackApis: [],
			audioApis: ["https://first.test/:id", "https://second.test/:id"],
		},
		playlists: [
			{ id: "album", type: "album", id_meting: "1", fallbackTracks },
			{ id: "other", type: "playlist", id_meting: "2" },
		],
	};
	runInNewContext(script, {
		window,
		document: { createElement: () => audio, body: { appendChild() {} } },
		managerConfigStr: JSON.stringify(config),
		localStorage: { getItem: () => null },
		fetch,
		URL,
		CustomEvent,
		AbortSignal,
		AbortController,
		setTimeout,
		clearTimeout,
	});
	return { manager: window.__fireflyMusic, audio, attempts };
}

test("a media error and play rejection advance only once, preserving position", async () => {
	const first = Promise.withResolvers();
	const { manager, audio, attempts } = player({
		play: () => (attempts.length === 1 ? first.promise : Promise.resolve()),
	});
	await manager.init();
	manager.togglePlay();
	audio.currentTime = 15;
	audio.error = { code: 4 };
	audio.dispatchEvent(new Event("error"));
	first.reject(new Error("unavailable"));
	audio.currentTime = 0;
	audio.duration = 100;
	audio.dispatchEvent(new Event("loadedmetadata"));
	await setImmediate();
	assert.deepEqual(attempts, ["first.test", "second.test"]);
	assert.equal(audio.currentTime, 15);
	assert.equal(manager.getState().isPlaying, true);
});

test("exhaustion stops playback and manual retry starts from the first source", async () => {
	let offline = true;
	const { manager, attempts } = player({
		play: async () => {
			if (offline) throw new Error("unavailable");
		},
	});
	await manager.init();
	manager.togglePlay();
	await setImmediate();
	assert.deepEqual(attempts, ["first.test", "second.test", "api.i-meto.com"]);
	assert.ok(manager.getState().error);
	assert.equal(manager.getState().pending, false);
	offline = false;
	manager.togglePlay();
	await setImmediate();
	assert.equal(attempts.at(-1), "first.test");
	assert.equal(manager.getState().error, null);
	assert.equal(manager.getState().isPlaying, true);
});

test("autoplay restrictions do not trigger failover", async () => {
	const { manager, attempts } = player({
		play: async () => {
			throw new DOMException("blocked", "NotAllowedError");
		},
	});
	await manager.init();
	manager.togglePlay();
	await setImmediate();
	assert.deepEqual(attempts, ["first.test"]);
	assert.ok(manager.getState().error);
	assert.equal(manager.getState().pending, false);
});

test("pausing while loading invalidates a late play result", async () => {
	const pending = Promise.withResolvers();
	const { manager, attempts } = player({ play: () => pending.promise });
	await manager.init();
	manager.togglePlay();
	assert.equal(manager.getState().pending, true);
	manager.togglePlay();
	pending.resolve();
	await setImmediate();
	assert.equal(manager.getState().isPlaying, false);
	assert.equal(manager.getState().pending, false);
	assert.equal(attempts.length, 1);
});

test("album fallback skips incompatible APIs and failed switches are retryable", async () => {
	const requests = [];
	let offline = true;
	const { manager } = player({
		fallbackTracks: [track],
		fetch: (url) => {
			requests.push(url);
			return offline ? new Response(null, { status: 404 }) : list();
		},
	});
	await manager.init();
	assert.deepEqual(requests, ["https://list.test/album/1"]);
	await manager.switchPlaylist("other");
	assert.equal(manager.getState().currentPlaylistId, "album");
	assert.equal(manager.getState().track.name, "Default");
	assert.equal(manager.getState().switchingId, null);
	offline = false;
	await manager.switchPlaylist("other");
	assert.equal(manager.getState().currentPlaylistId, "other");
});

test("a slow initial album cannot replace a manual selection", async () => {
	const album = Promise.withResolvers();
	const { manager } = player({
		fetch: (url) => (url.includes("/album/") ? album.promise : list()),
	});
	const init = manager.init();
	await manager.switchPlaylist("other");
	album.resolve(list());
	await init;
	assert.equal(manager.getState().currentPlaylistId, "other");
	assert.equal(manager.getState().isPlaying, true);
});
