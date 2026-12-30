/**
 * Topological sort (Kahn's algorithm).
 *
 * @param {Record<string, string[]>} graph - mapping of task name -> list of dependency names
 * @returns {string[]} task names ordered so every dependency precedes its dependents
 * @throws {Error} if the graph contains a cycle
 */
export function toposort(graph) {
	const nodes = [];
	const seen = new Set();
	for (const key of Object.keys(graph)) {
		if (!seen.has(key)) {
			seen.add(key);
			nodes.push(key);
		}
		for (const dep of graph[key]) {
			if (!seen.has(dep)) {
				seen.add(dep);
				nodes.push(dep);
			}
		}
	}

	const deps = new Map();
	for (const node of nodes) deps.set(node, new Set());
	for (const [key, dependencies] of Object.entries(graph)) {
		for (const dep of dependencies) deps.get(key).add(dep);
	}

	const dependents = new Map();
	for (const node of nodes) dependents.set(node, []);
	for (const [key, dependencies] of Object.entries(graph)) {
		for (const dep of dependencies) dependents.get(dep).push(key);
	}

	const ready = nodes.filter((node) => deps.get(node).size === 0);
	const order = [];
	const queue = [...ready];
	while (queue.length > 0) {
		const node = queue.shift();
		order.push(node);
		for (const dependent of dependents.get(node)) {
			const remaining = deps.get(dependent);
			remaining.delete(node);
			if (remaining.size === 0) queue.push(dependent);
		}
	}

	if (order.length !== nodes.length) {
		throw new Error('graph contains a cycle');
	}
	return order;
}
