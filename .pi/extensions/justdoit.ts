// /justdoit <request, or issue numbers>: triage, one confirmation, then the GitHub workflow takes over.
import { readFileSync } from "node:fs";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { parseTickets, PROMPT, summary } from "../../factory/tickets.mjs";

const { providers } = JSON.parse(readFileSync(new URL("../../factory/models.json", import.meta.url), "utf8"));

export default function (pi: ExtensionAPI) {
	for (const [name, provider] of Object.entries<any>(providers)) {
		const defaults = { input: ["text"], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
		pi.registerProvider(name, { ...provider, models: provider.models.map((m: any) => ({ ...defaults, name: m.id, ...m })) });
	}

	pi.registerCommand("justdoit", {
		description: "Hand a request or issue numbers to the factory",
		handler: async (args, ctx) => {
			const gh = async (...a: string[]) => {
				const r = await pi.exec("gh", a, { cwd: ctx.cwd });
				if (r.code !== 0) throw new Error(`gh ${a.slice(0, 2).join(" ")}: ${r.stderr}`);
				return r.stdout.trim();
			};
			const triage = async (request: string) => {
				if (!ctx.model) throw new Error("choose a model first");
				let content = `${PROMPT}\n\n<request>\n${request}\n</request>`;
				for (let attempt = 1; ; attempt++) {
					const reply = await ctx.modelRegistry.complete(ctx.model, { messages: [{ role: "user", content: [{ type: "text", text: content }], timestamp: Date.now() }] });
					if (reply.stopReason !== "stop") throw new Error(reply.errorMessage ?? reply.stopReason);
					const text = reply.content.map((c) => (c.type === "text" ? c.text : "")).join("");
					try {
						return parseTickets(text);
					} catch (error) {
						if (attempt === 3) throw error;
						content += `\n\nYour last reply was rejected: ${(error as Error).message}\nReply again with valid JSON.`;
					}
				}
			};

			const urls: string[] = [];
			try {
				if (!ctx.hasUI) throw new Error("needs an interactive session, because a person confirms the tickets");
				if (!args.trim()) throw new Error("usage: /justdoit <request, or issue numbers such as #12 #13>");
				const numbers = /^(#?\d+[\s,，]*)+$/.test(args.trim()) ? args.match(/\d+/g)! : [];
				const requests = numbers.length
					? await Promise.all(numbers.map(async (n) => ({ n, ...JSON.parse(await gh("issue", "view", n, "--json", "title,body")) })))
					: [{ n: "", title: "", body: args }];

				ctx.ui.notify("正在分类和拆票…", "info");
				const groups: { n: string; tickets: ReturnType<typeof parseTickets> }[] = [];
				for (const r of requests) groups.push({ n: r.n, tickets: await triage(`${r.title}\n\n${r.body}`) });
				const tickets = groups.flatMap((g) => g.tickets.map((t) => ({ ...t, from: g.n, body: g.n ? `${t.body}\n\n来自 #${g.n}` : t.body })));
				if (!(await ctx.ui.confirm(`开工这 ${tickets.length} 张票？`, summary(tickets)))) return ctx.ui.notify("已取消，没有创建任何票", "info");

				// Created without a label first: applying the label is what starts the factory.
				for (const t of tickets) {
					const url = await gh("issue", "create", "--title", t.title, "--body", t.body);
					await gh("issue", "edit", url, "--add-label", `factory:${t.kind}`);
					urls.push(`[${t.kind}] ${url}`);
				}
				for (const n of numbers) await gh("issue", "close", n, "--comment", `已转成工厂的票：\n${urls.filter((_, i) => tickets[i].from === n).join("\n")}`);
				ctx.ui.notify(`已开工：\n${urls.join("\n")}`, "info");
			} catch (error) {
				ctx.ui.notify(`justdoit: ${(error as Error).message}${urls.length ? `\n已经开工的票：\n${urls.join("\n")}` : ""}`, "error");
			}
		},
	});
}
