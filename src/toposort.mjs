/**
 * Topological sort (Kahn's algorithm).
 *
 * @param {Record<string, string[]>} graph - mapping of task name -> list of dependency names
 * @returns {string[]} task names ordered so every dependency precedes its dependents
 * @throws {Error} if the graph contains a cycle
 */
export function toposort(graph) {
	const nodes = [...new Set(Object.keys(graph).flatMap((key) => [key, ...graph[key]]))];
	const deps = new Map(nodes.map((node) => [node, new Set(graph[node])]));
	const dependents = new Map(nodes.map((node) => [node, []]));
	for (const [key, dependencies] of Object.entries(graph)) {
		for (const dep of dependencies) dependents.get(dep).push(key);
	}

	const order = [];
	const queue = nodes.filter((node) => deps.get(node).size === 0);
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
