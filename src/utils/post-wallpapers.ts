import { getCollection } from "astro:content";
import { readdirSync } from "node:fs";

export const directory = "src/assets/images/wallpapers";
export const siteImage = "wind-light.jpeg";

// 各分类按发表时间从早到晚选图，追加新图时放在队尾。
const preferences = new Map<string, string[]>([
	[
		"一些思考",
		[
			"3305f1d9c34a95cbb16cd85c7a9d8e20.png",
			"IMG_20260518_014542_438.jpg",
			"958b19245a29d5b1ad4cd38be8fb8086.jpeg",
			"lavender-warm.avif",
			"IMG_20260925_005339_378.jpg",
			"Image_1781139457599.jpg",
			"mutou-sad.jpeg",
			"IMG_20260102_015405_903.jpg",
		],
	],
	[
		"杂谈",
		[
			"town-cool.jpeg",
			"feixue.jpg",
			"IMG_20260610_024254_370.jpg",
			"star-warm.jpeg",
			"fu-warm.jpeg",
			"d4.avif",
		],
	],
	[
		"AIGC",
		[
			"bea-purple.jpeg",
			"ocean-deep.avif",
			"night-purple.avif",
			"cyan-bright.avif",
			"ffeb1f8b0b410d9cab404e39646b00fa.png",
			"light-gold.png",
		],
	],
	[
		"技术分享",
		[
			"sky-marine.avif",
			"blue-mid.avif",
			"92e6dc52b677d68497b29910a4f93589.png",
		],
	],
]);

// 在分页前统一分配，列表和分享卡片都按同一份文章顺序取图。
export async function getPostWallpapers() {
	const posts = await getCollection("posts", ({ data }) => !data.draft);
	posts.sort(
		(a, b) =>
			a.data.published.getTime() - b.data.published.getTime() ||
			a.id.localeCompare(b.id, "en"),
	);
	const available = new Set(
		readdirSync(directory)
			.filter((name) => /\.(avif|webp|jpe?g|png)$/i.test(name))
			.sort(),
	);
	available.delete(siteImage);
	const reserved = new Set([...preferences.values()].flat());
	const spare = [...available].filter((name) => !reserved.has(name));
	function pickImage(category: string) {
		const image =
			preferences.get(category)?.find((name) => available.has(name)) ??
			spare.shift() ??
			available.values().next().value;
		if (image) available.delete(image);
		return image;
	}
	return posts.map((post, index) => ({
		post,
		image: pickImage(post.data.category ?? ""),
		index,
	}));
}
