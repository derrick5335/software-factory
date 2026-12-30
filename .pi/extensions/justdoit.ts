// /justdoit <one task>, /justdothem <many>: triage, one confirmation, then the GitHub workflow takes over.
import { readFileSync } from "node:fs";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { parseTickets, PROMPT, summary } from "../../factory/tickets.mjs";

const { providers } = JSON.parse(readFileSync(new URL("../../factory/models.json", import.meta.url), "utf8"));

export default function (pi: ExtensionAPI) {
	for (const [name, provider] of Object.entries<any>(providers)) {
		const defaults = { input: ["text"], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
		pi.registerProvider(name, { ...provider, models: provider.models.map((m: any) => ({ ...defaults, name: m.id, ...m })) });
	}

	const command = (name: string, description: string, many: boolean) => pi.registerCommand(name, {
		description,
		handler: async (args, ctx) => {
			const gh = async (...a: string[]) => {
				const r = await pi.exec("gh", a, { cwd: ctx.cwd });
				if (r.code !== 0) throw new Error(`gh ${a.slice(0, 2).join(" ")}: ${r.stderr}`);
				return r.stdout.trim();
			};
			const triage = async (request: string, issues: number[]) => {
				if (!ctx.model) throw new Error("choose a model first");
				let content = `${PROMPT}\n\n<request>\n${request}\n</request>`;
				for (let attempt = 1; ; attempt++) {
					const reply = await ctx.modelRegistry.complete(ctx.model, { messages: [{ role: "user", content: [{ type: "text", text: content }], timestamp: Date.now() }] });
					if (reply.stopReason !== "stop") throw new Error(reply.errorMessage ?? reply.stopReason);
					const text = reply.content.map((c) => (c.type === "text" ? c.text : "")).join("");
					try {
						return parseTickets(text, issues);
					} catch (error) {
						if (attempt === 3) throw error;
						content += `\n\nYour last reply was rejected: ${(error as Error).message}\nReply again with valid JSON.`;
					}
				}
			};

			const made: { number: string; id: string; line: string }[] = [];
			try {
				if (!ctx.hasUI) throw new Error("needs an interactive session, because a person confirms the tickets");
				if (!args.trim()) throw new Error(`usage: /${name} <request, or issue numbers such as #12>`);
				const issues = /^(#?\d+[\s,，]*)+$/.test(args.trim()) ? [...new Set(args.match(/\d+/g)!.map(Number))] : [];
				if (!many && issues.length > 1) throw new Error("一次只做一个任务，多张票请用 /justdothem");
				const sources = await Promise.all(issues.map(async (n) => ({ n, ...JSON.parse(await gh("issue", "view", `${n}`, "--json", "title,body")) })));
				const request = issues.length ? sources.map((s) => `Issue ${s.n}: ${s.title}\n\n${s.body}`).join("\n\n---\n\n") : args;

				ctx.ui.notify("正在分类…", "info");
				const tickets = await triage(request, issues);
				if (!many && tickets.length > 1) throw new Error(`这是 ${tickets.length} 个任务，请用 /justdothem，或只留一个：\n${tickets.map((t) => `[${t.kind}] ${t.title}`).join("\n")}`);
				if (!(await ctx.ui.confirm(`开工这 ${tickets.length} 张票？`, summary(tickets)))) return ctx.ui.notify("已取消，没有创建任何票", "info");

				// Labels come last: a label starts the factory, and by then every dependency must be in place.
				const api = "repos/{owner}/{repo}/issues";
				for (const t of tickets) {
					const [number, id, url] = (await gh("api", api, "-f", `title=${t.title}`, "-f", `body=${t.body}`, "--jq", '"\\(.number) \\(.id) \\(.html_url)"')).split(" ");
					made.push({ number, id, line: `[${t.kind}] ${url}${t.after.length ? `（等 ${t.after.map((k) => `#${made[k - 1].number}`).join("、")}）` : ""}` });
				}
				for (const [i, t] of tickets.entries())
					for (const k of t.after) await gh("api", `${api}/${made[i].number}/dependencies/blocked_by`, "-F", `issue_id=${made[k - 1].id}`);
				for (const [i, t] of tickets.entries()) await gh("issue", "edit", made[i].number, "--add-label", `factory:${t.kind}`);
				for (const n of issues) await gh("issue", "close", `${n}`, "--comment", `已转成工厂的票：\n${made.filter((_, i) => tickets[i].from === n).map((m) => m.line).join("\n")}`);
				ctx.ui.notify(`已开工。fix 和 feature 会先出清单，等你在 GitHub 上批准：\n${made.map((m) => m.line).join("\n")}`, "info");
			} catch (error) {
				ctx.ui.notify(`${name}: ${(error as Error).message}${made.length ? `\n已经创建的票（没有 factory 标签的不会开工）：\n${made.map((m) => m.line).join("\n")}` : ""}`, "error");
			}
		},
	});
	command("justdoit", "Hand one task to the factory", false);
	command("justdothem", "Hand many tasks to the factory; dependent ones wait for each other", true);
}
