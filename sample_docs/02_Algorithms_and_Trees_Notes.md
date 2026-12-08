# Data Structures & Algorithms — Trees and Graph Traversal

## 1. Binary Search Trees (BST)
A **Binary Search Tree** maintains the invariant that for every node $x$, all keys in its left subtree are strictly less than $x.key$, and all keys in its right subtree are strictly greater than $x.key$.
- Average search, insertion, and deletion time complexity: $O(\log n)$.
- Worst-case skewed tree complexity: $O(n)$ unless balanced with AVL or Red-Black rotations.

## 2. Breadth-First Search vs Depth-First Search
- **Breadth-First Search (BFS)** uses a FIFO Queue to explore vertices level by level, guaranteeing the shortest path in unweighted graphs in $O(V + E)$ time.
- **Depth-First Search (DFS)** uses a LIFO Stack (or recursion) to explore as deep as possible before backtracking, useful for cycle detection and topological sorting.

## 3. Complexity Reference Table

| Algorithm | Data Structure | Time Complexity | Space Complexity |
| --- | --- | --- | --- |
| BFS | Queue (FIFO) | O(V + E) | O(V) |
| DFS | Stack (LIFO) | O(V + E) | O(V) |
| Dijkstra (Binary Heap) | Priority Queue | O((V + E) log V) | O(V) |
