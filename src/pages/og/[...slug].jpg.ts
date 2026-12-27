import type { CollectionEntry } from "astro:content";
import { readFileSync } from "node:fs";
import type { APIContext, GetStaticPaths } from "astro";
import satori from "satori";
import sharp from "sharp";
import { profileConfig, siteConfig } from "@/config";
import {
	directory,
	getPostWallpapers,
	siteImage,
} from "@/utils/post-wallpapers";
import { removeFileExtension } from "@/utils/url-utils";

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
	if (!siteConfig.generateOgImages) return [];
	const cards = await getPostWallpapers();
	return [
		{ params: { slug: "site" }, props: { image: siteImage } },
		...cards.map((props) => ({
			params: { slug: `posts/${removeFileExtension(props.post.id)}` },
			props,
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
