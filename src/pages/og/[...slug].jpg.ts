import { type CollectionEntry, getCollection } from "astro:content";
import { readdirSync, readFileSync } from "node:fs";
import type { APIContext, GetStaticPaths } from "astro";
import satori from "satori";
import sharp from "sharp";
import { profileConfig, siteConfig } from "@/config";
import { removeFileExtension } from "@/utils/url-utils";

export const prerender = true;

const directory = "src/assets/images/wallpapers";
const siteImage = "wind-light.jpeg";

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

export const getStaticPaths: GetStaticPaths = async () => {
	if (!siteConfig.generateOgImages) return [];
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
	return [
		{ params: { slug: "site" }, props: { image: siteImage } },
		...posts.map((post, index) => ({
			params: { slug: `posts/${removeFileExtension(post.id)}` },
			props: { post, image: pickImage(post.data.category ?? ""), index },
		})),
	];
};

const width = 1200;
const height = 630;
const font = readFileSync("src/assets/og/NotoSansSC-600.woff");

export async function GET({
	props,
}: APIContext<{
	post?: CollectionEntry<"posts">;
	image?: string;
	index: number;
}>) {
	const data = props.post?.data;
	const title = data?.title || siteConfig.title;
	const category = data?.category || "";
	const subtitle = data?.description || siteConfig.description;
	const date = data?.published
		.toISOString()
		.slice(0, 10)
		.replaceAll("-", " / ");
	const template = {
		type: "div",
		props: {
			style: {
				display: "flex",
				flexDirection: "column",
				width,
				height,
				padding: "54px 68px",
				color: "white",
				fontWeight: 600,
				backgroundImage:
					"linear-gradient(90deg, rgba(12,20,48,0.94) 0%, rgba(17,25,51,0.77) 54%, rgba(17,25,51,0.04) 100%)",
			},
			children: [
				{
					type: "div",
					props: {
						style: {
							display: "flex",
							fontSize: 28,
							alignItems: "center",
							gap: 18,
						},
						children: [
							{
								type: "div",
								props: {
									style: {
										width: 8,
										height: 30,
										borderRadius: 4,
										backgroundColor: "#90d8ff",
									},
								},
							},
							siteConfig.title,
							{
								type: "div",
								props: {
									style: { color: "#b9defc", fontSize: 24 },
									children: category || siteConfig.subtitle,
								},
							},
						],
					},
				},
				{
					type: "div",
					props: {
						style: {
							display: "flex",
							flexDirection: "column",
							flexGrow: 1,
							justifyContent: "center",
							gap: 24,
						},
						children: [
							{
								type: "div",
								props: {
									style: {
										width: 820,
										fontSize: title.length > 24 ? 52 : 68,
										lineHeight: 1.25,
										display: "block",
										lineClamp: 3,
										overflow: "hidden",
									},
									children: title,
								},
							},
							{
								type: "div",
								props: {
									style: {
										width: 740,
										fontSize: 27,
										lineHeight: 1.5,
										color: "#e2ecff",
										display: "block",
										lineClamp: 2,
										overflow: "hidden",
									},
									children: subtitle,
								},
							},
						],
					},
				},
				{
					type: "div",
					props: {
						style: { fontSize: 23, color: "#bfdbfa" },
						children: [
							profileConfig.name,
							date,
							new URL(siteConfig.site_url).hostname,
						]
							.filter(Boolean)
							.join("   ·   "),
					},
				},
			],
		},
	};
	const svg = await satori(template, {
		width,
		height,
		fonts: [{ name: "Noto Sans SC", data: font, weight: 600 }],
	});
	// 图库用完后沿用卡片的渐变遮罩，以不同底色排版，保留静态发布能力。
	const background = props.image
		? sharp(`${directory}/${props.image}`).resize(width, height)
		: sharp({
				create: {
					width,
					height,
					channels: 3,
					background: `hsl(${(props.index * 137.508) % 360}, 42%, 42%)`,
				},
			});
	const jpeg = await background
		.composite([{ input: Buffer.from(svg) }])
		.jpeg({ quality: 88 })
		.toBuffer();
	return new Response(new Uint8Array(jpeg), {
		headers: { "Content-Type": "image/jpeg" },
	});
}
