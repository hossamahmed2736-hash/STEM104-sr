// Dijkstra's Shortest Path Algorithm - Road Network Optimization

// State
const state = {
    nodes: [],
    edges: [],
    mode: 'select', // 'add-node', 'add-edge', 'select'
    selectedNode: null,
    tempEdgeStart: null,
    startNode: null,
    endNode: null,
    shortestPath: null,
    visitedNodes: new Set(),
    nodeCounter: 0
};

// Canvas setup
const canvas = document.getElementById('roadCanvas');
const ctx = canvas.getContext('2d');

// Initialize canvas size
function initCanvas() {
    const container = canvas.parentElement;
    canvas.width = container.clientWidth;
    canvas.height = 500;
    drawNetwork();
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    initCanvas();
    initializeEventListeners();
    loadPresetNetwork();
    updateNodeSelectors();
});

// Event Listeners
function initializeEventListeners() {
    document.getElementById('btn-add-node').addEventListener('click', () => setMode('add-node'));
    document.getElementById('btn-add-edge').addEventListener('click', () => setMode('add-edge'));
    document.getElementById('btn-select').addEventListener('click', () => setMode('select'));
    document.getElementById('btn-find-path').addEventListener('click', findShortestPath);
    document.getElementById('btn-clear-path').addEventListener('click', clearPath);
    document.getElementById('btn-reset').addEventListener('click', resetNetwork);
    document.getElementById('btn-load-traffic').addEventListener('click', loadTrafficData);
    
    canvas.addEventListener('click', handleCanvasClick);
    canvas.addEventListener('mousemove', handleCanvasMove);
    
    document.getElementById('start-node').addEventListener('change', (e) => {
        state.startNode = e.target.value;
        drawNetwork();
    });
    
    document.getElementById('end-node').addEventListener('change', (e) => {
        state.endNode = e.target.value;
        drawNetwork();
    });
    
    window.addEventListener('resize', initCanvas);
}

// Set interaction mode
function setMode(mode) {
    state.mode = mode;
    state.tempEdgeStart = null;
    
    // Update button states
    document.querySelectorAll('.btn-mode').forEach(btn => btn.classList.remove('active'));
    
    if (mode === 'add-node') {
        document.getElementById('btn-add-node').classList.add('active');
        updateCanvasInfo('Click on the canvas to add nodes');
    } else if (mode === 'add-edge') {
        document.getElementById('btn-add-edge').classList.add('active');
        updateCanvasInfo('Click two nodes to create a route between them');
    } else {
        document.getElementById('btn-select').classList.add('active');
        updateCanvasInfo('Click nodes to select start/end points');
    }
    
    drawNetwork();
}

// Update canvas info text
function updateCanvasInfo(text) {
    document.getElementById('canvasInfo').textContent = text;
}

// Handle canvas click
function handleCanvasClick(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    if (state.mode === 'add-node') {
        addNode(x, y);
    } else if (state.mode === 'add-edge') {
        handleEdgeCreation(x, y);
    } else if (state.mode === 'select') {
        selectNode(x, y);
    }
}

// Handle canvas mouse move
function handleCanvasMove(e) {
    if (state.mode !== 'add-edge' || !state.tempEdgeStart) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    drawNetwork();
    
    // Draw temporary edge
    ctx.strokeStyle = '#6b7280';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(state.tempEdgeStart.x, state.tempEdgeStart.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.setLineDash([]);
}

// Add new node
function addNode(x, y) {
    const id = `Node${++state.nodeCounter}`;
    const node = { id, x, y, label: id };
    state.nodes.push(node);
    
    updateNodeSelectors();
    updateNodesList();
    drawNetwork();
    
    console.log(`Added node: ${id} at (${Math.round(x)}, ${Math.round(y)})`);
}

// Handle edge creation
function handleEdgeCreation(x, y) {
    const clickedNode = findNodeAt(x, y);
    
    if (!clickedNode) return;
    
    if (!state.tempEdgeStart) {
        state.tempEdgeStart = clickedNode;
        updateCanvasInfo(`Selected ${clickedNode.label}. Click another node to create route.`);
    } else {
        if (state.tempEdgeStart.id !== clickedNode.id) {
            addEdge(state.tempEdgeStart, clickedNode);
        }
        state.tempEdgeStart = null;
        updateCanvasInfo('Click two nodes to create a route between them');
    }
    
    drawNetwork();
}

// Add edge between two nodes
function addEdge(node1, node2) {
    // Check if edge already exists
    const exists = state.edges.some(e => 
        (e.from === node1.id && e.to === node2.id) ||
        (e.from === node2.id && e.to === node1.id)
    );
    
    if (exists) {
        alert('Route already exists between these nodes!');
        return;
    }
    
    // Calculate distance
    const distance = Math.round(Math.sqrt(
        Math.pow(node2.x - node1.x, 2) + Math.pow(node2.y - node1.y, 2)
    ));
    
    const edge = {
        from: node1.id,
        to: node2.id,
        weight: distance,
        originalWeight: distance
    };
    
    state.edges.push(edge);
    drawNetwork();
    
    console.log(`Added edge: ${node1.label} <-> ${node2.label}, distance: ${distance}`);
}

// Select node for start/end
function selectNode(x, y) {
    const clickedNode = findNodeAt(x, y);
    
    if (!clickedNode) return;
    
    if (!state.startNode) {
        state.startNode = clickedNode.id;
        document.getElementById('start-node').value = clickedNode.id;
        updateCanvasInfo(`Start: ${clickedNode.label}. Select end node.`);
    } else if (!state.endNode) {
        if (clickedNode.id !== state.startNode) {
            state.endNode = clickedNode.id;
            document.getElementById('end-node').value = clickedNode.id;
            updateCanvasInfo(`Start: ${state.startNode}, End: ${clickedNode.label}. Click "Find Path".`);
        }
    } else {
        // Reset and start over
        state.startNode = clickedNode.id;
        state.endNode = null;
        document.getElementById('start-node').value = clickedNode.id;
        document.getElementById('end-node').value = '';
        updateCanvasInfo(`Start: ${clickedNode.label}. Select end node.`);
    }
    
    drawNetwork();
}

// Find node at coordinates
function findNodeAt(x, y) {
    const radius = 20;
    return state.nodes.find(node => {
        const distance = Math.sqrt(Math.pow(node.x - x, 2) + Math.pow(node.y - y, 2));
        return distance <= radius;
    });
}

// Dijkstra's Algorithm
function dijkstra(startId, endId) {
    const distances = {};
    const previous = {};
    const unvisited = new Set();
    const steps = [];
    
    // Initialize
    state.nodes.forEach(node => {
        distances[node.id] = Infinity;
        previous[node.id] = null;
        unvisited.add(node.id);
    });
    
    distances[startId] = 0;
    steps.push(`Step 1: Initialize - Set distance to start node (${startId}) = 0, all others = ∞`);
    
    let stepCount = 2;
    
    while (unvisited.size > 0) {
        // Find node with minimum distance
        let currentNode = null;
        let minDistance = Infinity;
        
        unvisited.forEach(nodeId => {
            if (distances[nodeId] < minDistance) {
                minDistance = distances[nodeId];
                currentNode = nodeId;
            }
        });
        
        if (currentNode === null || minDistance === Infinity) break;
        
        unvisited.delete(currentNode);
        state.visitedNodes.add(currentNode);
        
        steps.push(`Step ${stepCount++}: Visit ${currentNode} (distance: ${Math.round(distances[currentNode])})`);
        
        // Stop if we reached the end
        if (currentNode === endId) {
            steps.push(`Step ${stepCount}: Reached destination ${endId}!`);
            break;
        }
        
        // Check neighbors
        const neighbors = getNeighbors(currentNode);
        
        neighbors.forEach(({ nodeId, weight }) => {
            if (!unvisited.has(nodeId)) return;
            
            const newDistance = distances[currentNode] + weight;
            
            if (newDistance < distances[nodeId]) {
                distances[nodeId] = newDistance;
                previous[nodeId] = currentNode;
                steps.push(`  → Update ${nodeId}: distance = ${Math.round(newDistance)} (via ${currentNode})`);
            }
        });
    }
    
    // Reconstruct path
    const path = [];
    let current = endId;
    
    while (current !== null) {
        path.unshift(current);
        current = previous[current];
    }
    
    if (path[0] !== startId) {
        return { path: null, distance: Infinity, steps };
    }
    
    return {
        path,
        distance: Math.round(distances[endId]),
        steps
    };
}

// Get neighbors of a node
function getNeighbors(nodeId) {
    const neighbors = [];
    
    state.edges.forEach(edge => {
        if (edge.from === nodeId) {
            neighbors.push({ nodeId: edge.to, weight: edge.weight });
        } else if (edge.to === nodeId) {
            neighbors.push({ nodeId: edge.from, weight: edge.weight });
        }
    });
    
    return neighbors;
}

// Find shortest path
function findShortestPath() {
    if (!state.startNode || !state.endNode) {
        alert('Please select both start and end nodes!');
        return;
    }
    
    if (state.nodes.length === 0) {
        alert('Please add some nodes first!');
        return;
    }
    
    // Update status
    document.getElementById('algo-status').textContent = 'Running...';
    document.getElementById('algo-status').className = 'value status-running';
    
    // Clear previous results
    state.visitedNodes.clear();
    
    // Run Dijkstra's algorithm
    const result = dijkstra(state.startNode, state.endNode);
    
    state.shortestPath = result.path;
    
    // Display results
    displayResults(result);
    displaySteps(result.steps);
    
    // Update status
    document.getElementById('algo-status').textContent = 'Complete';
    document.getElementById('algo-status').className = 'value status-complete';
    
    drawNetwork();
}

// Display results
function displayResults(result) {
    const resultsContent = document.getElementById('results-content');
    
    if (!result.path) {
        resultsContent.innerHTML = `
            <div class="no-result">
                <i class="fas fa-times-circle" style="color: var(--danger);"></i>
                <p>No path found between selected nodes</p>
            </div>
        `;
        return;
    }
    
    const pathHtml = result.path.map((nodeId, index) => {
        if (index < result.path.length - 1) {
            return `<span class="path-node">${nodeId}</span><i class="fas fa-arrow-right path-arrow"></i>`;
        }
        return `<span class="path-node">${nodeId}</span>`;
    }).join('');
    
    resultsContent.innerHTML = `
        <div class="result-path">
            <h4><i class="fas fa-route"></i> Shortest Path Found</h4>
            <div class="path-nodes">${pathHtml}</div>
            <div class="path-distance">
                <span class="label">Total Distance:</span>
                <span class="value">${result.distance} units</span>
            </div>
        </div>
    `;
}

// Display algorithm steps
function displaySteps(steps) {
    const stepsContent = document.getElementById('steps-content');
    
    stepsContent.innerHTML = steps.map((step, index) => `
        <div class="step-item">
            <div class="step-number">${index + 1}</div>
            <div class="step-text">${step}</div>
        </div>
    `).join('');
}

// Clear path
function clearPath() {
    state.shortestPath = null;
    state.visitedNodes.clear();
    state.startNode = null;
    state.endNode = null;
    
    document.getElementById('start-node').value = '';
    document.getElementById('end-node').value = '';
    document.getElementById('results-content').innerHTML = `
        <div class="no-result">
            <i class="fas fa-search"></i>
            <p>Run algorithm to see results</p>
        </div>
    `;
    document.getElementById('steps-content').innerHTML = `
        <div class="step-placeholder">
            <i class="fas fa-play"></i>
            <p>Algorithm steps will appear here during execution</p>
        </div>
    `;
    
    document.getElementById('algo-status').textContent = 'Ready';
    document.getElementById('algo-status').className = 'value status-ready';
    
    updateCanvasInfo('Click nodes to select start/end points');
    drawNetwork();
}

// Reset network
function resetNetwork() {
    if (confirm('Are you sure you want to reset the entire network?')) {
        state.nodes = [];
        state.edges = [];
        state.nodeCounter = 0;
        clearPath();
        updateNodeSelectors();
        updateNodesList();
        drawNetwork();
        updateCanvasInfo('Network cleared. Add nodes to begin.');
    }
}

// Load preset network
function loadPresetNetwork() {
    // Create a sample road network
    const presetNodes = [
        { id: 'A', x: 100, y: 100, label: 'A' },
        { id: 'B', x: 300, y: 80, label: 'B' },
        { id: 'C', x: 500, y: 100, label: 'C' },
        { id: 'D', x: 150, y: 250, label: 'D' },
        { id: 'E', x: 350, y: 250, label: 'E' },
        { id: 'F', x: 550, y: 270, label: 'F' },
        { id: 'G', x: 250, y: 400, label: 'G' },
        { id: 'H', x: 450, y: 420, label: 'H' }
    ];
    
    const presetEdges = [
        { from: 'A', to: 'B' },
        { from: 'B', to: 'C' },
        { from: 'A', to: 'D' },
        { from: 'B', to: 'E' },
        { from: 'C', to: 'F' },
        { from: 'D', to: 'E' },
        { from: 'E', to: 'F' },
        { from: 'D', to: 'G' },
        { from: 'E', to: 'H' },
        { from: 'G', to: 'H' },
        { from: 'F', to: 'H' }
    ];
    
    state.nodes = presetNodes;
    state.nodeCounter = state.nodes.length;
    
    presetEdges.forEach(({ from, to }) => {
        const node1 = state.nodes.find(n => n.id === from);
        const node2 = state.nodes.find(n => n.id === to);
        
        const distance = Math.round(Math.sqrt(
            Math.pow(node2.x - node1.x, 2) + Math.pow(node2.y - node1.y, 2)
        ));
        
        state.edges.push({
            from,
            to,
            weight: distance,
            originalWeight: distance
        });
    });
    
    updateNodeSelectors();
    updateNodesList();
    drawNetwork();
}

// Load traffic data from main dashboard
function loadTrafficData() {
    // Try to get traffic data from main window or localStorage
    let trafficCount = 0;
    
    if (window.opener && window.opener.SmartRoad) {
        const mainState = window.opener.SmartRoad.getState();
        trafficCount = mainState.totalCount || 0;
    } else {
        // Try localStorage
        const stored = localStorage.getItem('trafficData');
        if (stored) {
            trafficCount = JSON.parse(stored).totalCount || 0;
        }
    }
    
    // Adjust edge weights based on traffic
    let congestedRoutes = 0;
    
    state.edges.forEach(edge => {
        // Simulate traffic impact: high traffic increases route weight
        const trafficFactor = 1 + (trafficCount * 0.05); // 5% increase per vehicle
        edge.weight = Math.round(edge.originalWeight * trafficFactor);
        
        if (trafficFactor > 1.5) {
            congestedRoutes++;
        }
    });
    
    // Update UI
    document.getElementById('current-traffic').textContent = `${trafficCount} vehicles`;
    document.getElementById('congested-routes').textContent = `${congestedRoutes} routes`;
    
    drawNetwork();
    
    alert(`Traffic data loaded!\n\nCurrent Traffic: ${trafficCount} vehicles\nCongested Routes: ${congestedRoutes}\n\nRoute weights have been adjusted based on traffic conditions.`);
}

// Update node selectors
function updateNodeSelectors() {
    const startSelect = document.getElementById('start-node');
    const endSelect = document.getElementById('end-node');
    
    const startValue = startSelect.value;
    const endValue = endSelect.value;
    
    startSelect.innerHTML = '<option value="">Select start...</option>';
    endSelect.innerHTML = '<option value="">Select end...</option>';
    
    state.nodes.forEach(node => {
        startSelect.innerHTML += `<option value="${node.id}">${node.label}</option>`;
        endSelect.innerHTML += `<option value="${node.id}">${node.label}</option>`;
    });
    
    startSelect.value = startValue;
    endSelect.value = endValue;
}

// Update nodes list
function updateNodesList() {
    const nodesList = document.getElementById('nodes-list');
    
    if (state.nodes.length === 0) {
        nodesList.innerHTML = `
            <div class="empty-list">
                <i class="fas fa-plus"></i>
                <p>Add nodes to the map</p>
            </div>
        `;
        return;
    }
    
    nodesList.innerHTML = state.nodes.map(node => `
        <div class="node-item">
            <span class="node-name">${node.label}</span>
            <button class="node-delete" onclick="deleteNode('${node.id}')">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `).join('');
}

// Delete node
function deleteNode(nodeId) {
    if (confirm(`Delete node ${nodeId}?`)) {
        state.nodes = state.nodes.filter(n => n.id !== nodeId);
        state.edges = state.edges.filter(e => e.from !== nodeId && e.to !== nodeId);
        
        if (state.startNode === nodeId) state.startNode = null;
        if (state.endNode === nodeId) state.endNode = null;
        
        updateNodeSelectors();
        updateNodesList();
        clearPath();
        drawNetwork();
    }
}

// Draw network
function drawNetwork() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw edges
    state.edges.forEach(edge => {
        const node1 = state.nodes.find(n => n.id === edge.from);
        const node2 = state.nodes.find(n => n.id === edge.to);
        
        if (!node1 || !node2) return;
        
        // Check if edge is in shortest path
        const isInPath = state.shortestPath && 
            state.shortestPath.some((nodeId, index) => {
                if (index < state.shortestPath.length - 1) {
                    return (nodeId === edge.from && state.shortestPath[index + 1] === edge.to) ||
                           (nodeId === edge.to && state.shortestPath[index + 1] === edge.from);
                }
                return false;
            });
        
        // Style based on path membership
        if (isInPath) {
            ctx.strokeStyle = '#10b981';
            ctx.lineWidth = 4;
        } else {
            ctx.strokeStyle = '#6b7280';
            ctx.lineWidth = 2;
        }
        
        // Draw edge
        ctx.beginPath();
        ctx.moveTo(node1.x, node1.y);
        ctx.lineTo(node2.x, node2.y);
        ctx.stroke();
        
        // Draw weight label
        const midX = (node1.x + node2.x) / 2;
        const midY = (node1.y + node2.y) / 2;
        
        ctx.fillStyle = 'white';
        ctx.fillRect(midX - 15, midY - 10, 30, 20);
        ctx.fillStyle = isInPath ? '#10b981' : '#6b7280';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(edge.weight, midX, midY);
    });
    
    // Draw nodes
    state.nodes.forEach(node => {
        let color = 'white';
        let borderColor = '#1f2937';
        
        // Color based on role
        if (node.id === state.startNode) {
            color = '#10b981';
            borderColor = '#059669';
        } else if (node.id === state.endNode) {
            color = '#ef4444';
            borderColor = '#dc2626';
        } else if (state.visitedNodes.has(node.id)) {
            color = '#f59e0b';
            borderColor = '#d97706';
        }
        
        // Draw node
        ctx.beginPath();
        ctx.arc(node.x, node.y, 20, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 3;
        ctx.stroke();
        
        // Draw label
        ctx.fillStyle = node.id === state.startNode || node.id === state.endNode ? 'white' : borderColor;
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(node.label, node.x, node.y);
    });
}

// Export for external access
window.PathFinding = {
    loadTrafficData,
    getState: () => ({ ...state })
};

console.log('%c Dijkstra\'s Algorithm Loaded ', 'background: #667eea; color: white; font-size: 16px; padding: 8px;');
console.log('%c Route Optimization Ready ✓ ', 'background: #10b981; color: white; font-size: 14px; padding: 5px;');