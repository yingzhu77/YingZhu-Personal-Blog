import { type CollectionEntry, getCollection } from "astro:content";
import { readFileSync } from "node:fs";
import type { APIContext, GetStaticPaths } from "astro";
import satori from "satori";
import sharp from "sharp";
import { profileConfig, siteConfig } from "@/config";
import { removeFileExtension } from "@/utils/url-utils";

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
	if (!siteConfig.generateOgImages) return [];
	const posts = await getCollection("posts", ({ data }) => !data.draft);
	return [
		{ params: { slug: "site" } },
		...posts.map((post) => ({
			params: { slug: `posts/${removeFileExtension(post.id)}` },
			props: { post },
		})),
	];
};

const wallpapers: Record<string, string> = {
	一些思考: "Image_1781139457599.jpg",
	杂谈: "town-cool.jpeg",
	AIGC: "night-purple.avif",
	技术分享: "sky-marine.avif",
};
const width = 1200;
const height = 630;
const font = readFileSync("src/assets/og/NotoSansSC-600.woff");

export async function GET({
	props,
}: APIContext<{ post?: CollectionEntry<"posts"> }>) {
	const data = props.post?.data;
	const title = data?.title || siteConfig.title;
	const category = data?.category || "";
	const image = wallpapers[category] ?? "Image_1781139457599.jpg";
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
	const jpeg = await sharp(`src/assets/images/wallpapers/${image}`)
		.resize(width, height)
		.composite([{ input: Buffer.from(svg) }])
		.jpeg({ quality: 88 })
		.toBuffer();
	return new Response(new Uint8Array(jpeg), {
		headers: { "Content-Type": "image/jpeg" },
	});
}
