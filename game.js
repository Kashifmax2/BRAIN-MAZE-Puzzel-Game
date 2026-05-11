// VIP Brain Maze Extreme Edition - Complete Game Logic

// ==================== CONFIGURATION ====================
const CONFIG = {
    TILE_SIZE: 36,
    MOVE_COOLDOWN: 120,
    BASE_TIME: 75,
    MIN_TIME: 40,
    POINTS_PER_LEVEL: 100,
    TIME_BONUS_MULTIPLIER: 15,
    MOVES_BONUS_BASE: 50,
    MAX_LEVELS: 30,
    HINT_DURATION: 3000
};

// ==================== TILE TYPES ====================
const TILES = {
    PATH: 0,
    WALL: 1,
    START: 2,
    GOAL: 3,
    KEY: 4,
    DOOR: 5,
    SPIKE: 6,
    FIRE: 7,
    TELEPORT: 8,
    FAKE_GOAL: 9
};

// ==================== GAME STATE ====================
let gameState = {
    currentLevel: 1,
    score: 0,
    timer: CONFIG.BASE_TIME,
    timerInterval: null,
    player: { x: 0, y: 0 },
    direction: 'right',
    isMoving: false,
    lastMoveTime: 0,
    grid: [],
    gridWidth: 0,
    gridHeight: 0,
    keysCollected: 0,
    totalKeys: 0,
    doorsOpen: [],
    moves: 0,
    gameOverReason: '',
    hintsRemaining: 3,
    hintActive: false
};

// ==================== DOM ELEMENTS ====================
const DOM = {
    screens: {
        start: document.getElementById('start-screen'),
        game: document.getElementById('game-screen'),
        levelComplete: document.getElementById('level-complete-screen'),
        gameOver: document.getElementById('game-over-screen'),
        victory: document.getElementById('victory-screen')
    },
    buttons: {
        start: document.getElementById('start-btn'),
        nextLevel: document.getElementById('next-level-btn'),
        restart: document.getElementById('restart-btn'),
        playAgain: document.getElementById('play-again-btn'),
        hint: document.getElementById('hint-btn'),
        restartLevel: document.getElementById('restart-level-btn')
    },
    hud: {
        level: document.getElementById('level-display'),
        timer: document.getElementById('timer-display'),
        score: document.getElementById('score-display'),
        keys: document.getElementById('keys-display'),
        timerItem: document.querySelector('.timer-hud')
    },
    stats: {
        timeBonus: document.getElementById('time-bonus'),
        movesBonus: document.getElementById('moves-bonus'),
        levelScore: document.getElementById('level-score'),
        totalScore: document.getElementById('total-score'),
        finalScore: document.getElementById('final-score'),
        levelsCompleted: document.getElementById('levels-completed'),
        victoryScore: document.getElementById('victory-score'),
        levelBadge: document.getElementById('level-badge'),
        failReason: document.getElementById('fail-reason')
    },
    maze: document.getElementById('maze'),
    messageBox: document.getElementById('message-box')
};

// ==================== LEVEL GENERATION ====================

function generateMaze(level) {
    // Size increases with level - must be ODD numbers for proper maze
    let size;
    if (level <= 5) size = 9;
    else if (level <= 10) size = 11;
    else if (level <= 15) size = 13;
    else if (level <= 25) size = 15;
    else size = 15; // Cap at 15 to keep playable
    
    const width = size;
    const height = size;
    
    // Initialize grid with all walls
    const grid = Array(height).fill(null).map(() => Array(width).fill(TILES.WALL));
    
    // Recursive backtracking maze generator (iterative for safety)
    const stack = [];
    const startX = 1, startY = 1;
    grid[startY][startX] = TILES.PATH;
    stack.push({ x: startX, y: startY });
    
    while (stack.length > 0) {
        const current = stack[stack.length - 1];
        
        // Find unvisited neighbors (2 cells away)
        const neighbors = [];
        const dirs = [
            { dx: 0, dy: -2 },
            { dx: 0, dy: 2 },
            { dx: -2, dy: 0 },
            { dx: 2, dy: 0 }
        ];
        
        for (const dir of dirs) {
            const nx = current.x + dir.dx;
            const ny = current.y + dir.dy;
            
            if (nx > 0 && nx < width - 1 && ny > 0 && ny < height - 1 && 
                grid[ny][nx] === TILES.WALL) {
                neighbors.push({ x: nx, y: ny, dx: dir.dx, dy: dir.dy });
            }
        }
        
        if (neighbors.length > 0) {
            // Pick random neighbor
            const next = neighbors[Math.floor(Math.random() * neighbors.length)];
            
            // Carve wall between current and next
            grid[current.y + next.dy / 2][current.x + next.dx / 2] = TILES.PATH;
            grid[next.y][next.x] = TILES.PATH;
            
            stack.push({ x: next.x, y: next.y });
        } else {
            stack.pop();
        }
    }
    
    // For higher levels, add a FEW extra connections (keep maze structured)
    if (level >= 10) {
        const extraConnections = Math.min(Math.floor(level / 6), 3);
        for (let i = 0; i < extraConnections; i++) {
            const x = 2 + Math.floor(Math.random() * (width - 4));
            const y = 2 + Math.floor(Math.random() * (height - 4));
            if (grid[y][x] === TILES.WALL) {
                // Only remove wall if it connects two existing paths (creates loop)
                const adjacent = [
                    grid[y - 1][x], grid[y + 1][x],
                    grid[y][x - 1], grid[y][x + 1]
                ].filter(t => t === TILES.PATH).length;
                if (adjacent === 2) {
                    grid[y][x] = TILES.PATH;
                }
            }
        }
    }
    
    // Set start and goal
    grid[1][1] = TILES.START;
    grid[height - 2][width - 2] = TILES.GOAL;
    
    return { grid, width, height };
}

// BFS pathfinding to ensure solvability
function findPath(grid, startX, startY, endX, endY, ignoreDoors = false) {
    const height = grid.length;
    const width = grid[0].length;
    const visited = Array(height).fill(null).map(() => Array(width).fill(false));
    const parent = Array(height).fill(null).map(() => Array(width).fill(null));
    
    const queue = [{ x: startX, y: startY }];
    visited[startY][startX] = true;
    
    while (queue.length > 0) {
        const { x, y } = queue.shift();
        
        if (x === endX && y === endY) {
            // Reconstruct path
            const path = [];
            let curr = { x, y };
            while (curr) {
                path.unshift(curr);
                curr = parent[curr.y][curr.x];
            }
            return path;
        }
        
        const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        for (const [dx, dy] of dirs) {
            const nx = x + dx;
            const ny = y + dy;
            
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            if (visited[ny][nx]) continue;
            
            const tile = grid[ny][nx];
            // Walkable: PATH, START, GOAL, KEY. Optional: DOOR
            const walkable = tile === TILES.PATH || tile === TILES.START || 
                            tile === TILES.GOAL || tile === TILES.KEY ||
                            (ignoreDoors && tile === TILES.DOOR);
            
            if (walkable) {
                visited[ny][nx] = true;
                parent[ny][nx] = { x, y };
                queue.push({ x: nx, y: ny });
            }
        }
    }
    
    return null;
}

function addKeysAndDoors(grid, level) {
    const width = grid[0].length;
    const height = grid.length;
    
    // Determine number of keys based on level
    let numKeys = 0;
    if (level >= 3 && level <= 7) numKeys = 1;
    else if (level >= 8 && level <= 14) numKeys = 2;
    else if (level >= 15) numKeys = 3;
    
    if (numKeys === 0) return { keys: 0, doors: 0 };
    
    const startX = 1, startY = 1;
    const goalX = width - 2, goalY = height - 2;
    
    // Get the optimal path from start to goal
    const mainPath = findPath(grid, startX, startY, goalX, goalY);
    if (!mainPath || mainPath.length < 6) return { keys: 0, doors: 0 };
    
    let keysAdded = 0;
    let doorsAdded = 0;
    
    // Place doors along the main path (close to goal but not adjacent to start)
    const doorCandidates = [];
    for (let i = Math.floor(mainPath.length * 0.5); i < mainPath.length - 1; i++) {
        const pos = mainPath[i];
        if (grid[pos.y][pos.x] === TILES.PATH) {
            doorCandidates.push(pos);
        }
    }
    
    // Place doors at chokepoints
    for (let i = doorCandidates.length - 1; i >= 0 && doorsAdded < numKeys; i--) {
        const pos = doorCandidates[i];
        // Make sure doors aren't right next to each other
        let tooClose = false;
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = pos.x + dx, ny = pos.y + dy;
                if (nx >= 0 && nx < width && ny >= 0 && ny < height && 
                    grid[ny][nx] === TILES.DOOR) {
                    tooClose = true;
                }
            }
        }
        if (!tooClose) {
            grid[pos.y][pos.x] = TILES.DOOR;
            doorsAdded++;
        }
    }
    
    // Now place keys in areas REACHABLE from start WITHOUT passing through doors
    // Find all reachable tiles from start (without going through doors)
    const reachable = [];
    const visited = Array(height).fill(null).map(() => Array(width).fill(false));
    const queue = [{ x: startX, y: startY }];
    visited[startY][startX] = true;
    
    while (queue.length > 0) {
        const { x, y } = queue.shift();
        if (grid[y][x] === TILES.PATH && (x !== startX || y !== startY)) {
            reachable.push({ x, y });
        }
        
        const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        for (const [dx, dy] of dirs) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            if (visited[ny][nx]) continue;
            const tile = grid[ny][nx];
            if (tile === TILES.PATH || tile === TILES.START || tile === TILES.GOAL) {
                visited[ny][nx] = true;
                queue.push({ x: nx, y: ny });
            }
        }
    }
    
    if (reachable.length === 0) return { keys: 0, doors: doorsAdded };
    
    // Shuffle reachable tiles
    reachable.sort(() => Math.random() - 0.5);
    
    // Prefer tiles that are far from start (more challenging)
    reachable.sort((a, b) => {
        const distA = Math.abs(a.x - startX) + Math.abs(a.y - startY);
        const distB = Math.abs(b.x - startX) + Math.abs(b.y - startY);
        return distB - distA;
    });
    
    // Place keys
    for (const pos of reachable) {
        if (keysAdded >= numKeys) break;
        
        // Don't place key on goal or main path's last tiles
        if (grid[pos.y][pos.x] === TILES.PATH) {
            grid[pos.y][pos.x] = TILES.KEY;
            keysAdded++;
        }
    }
    
    // If we couldn't place enough keys, remove extra doors
    while (doorsAdded > keysAdded) {
        // Find a door and remove it
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (grid[y][x] === TILES.DOOR) {
                    grid[y][x] = TILES.PATH;
                    doorsAdded--;
                    break;
                }
            }
            if (doorsAdded === keysAdded) break;
        }
    }
    
    return { keys: keysAdded, doors: doorsAdded };
}

function addTraps(grid, level) {
    const paths = [];
    const width = grid[0].length;
    const height = grid.length;
    
    // Find path tiles away from start
    for (let y = 2; y < height - 2; y++) {
        for (let x = 2; x < width - 2; x++) {
            if (grid[y][x] === TILES.PATH) {
                const distFromStart = Math.abs(x - 1) + Math.abs(y - 1);
                if (distFromStart > 3) {
                    paths.push({ x, y });
                }
            }
        }
    }
    
    paths.sort(() => Math.random() - 0.5);
    
    // Calculate trap count based on level
    let trapCount = 0;
    if (level >= 6 && level <= 10) trapCount = Math.floor((level - 5)) + 1;
    else if (level >= 11 && level <= 20) trapCount = Math.min(level - 5, 10);
    else if (level >= 21) trapCount = Math.min(level - 10, 15);
    
    // Available trap types based on level (no fake goal in regular pool)
    const regularTraps = [];
    if (level >= 6) regularTraps.push(TILES.SPIKE);
    if (level >= 8) regularTraps.push(TILES.FIRE);
    if (level >= 10) regularTraps.push(TILES.TELEPORT);
    
    if (regularTraps.length === 0) return 0;
    
    // Limit fake goals to MAX 1 per level (only on level 13+)
    const maxFakeGoals = level >= 13 ? 1 : 0;
    let fakeGoalsAdded = 0;
    
    let trapsAdded = 0;
    for (const pos of paths) {
        if (trapsAdded >= trapCount) break;
        
        // Don't place trap if it's a chokepoint (would block only path)
        const adjacentWalls = [
            [pos.x - 1, pos.y], [pos.x + 1, pos.y],
            [pos.x, pos.y - 1], [pos.x, pos.y + 1]
        ].filter(([x, y]) => x >= 0 && x < width && y >= 0 && y < height && 
                 grid[y][x] === TILES.WALL).length;
        
        // Skip dead-end corridors (3+ walls = chokepoint)
        if (adjacentWalls >= 3) continue;
        
        // Temporarily place trap and check if path still exists
        const originalTile = grid[pos.y][pos.x];
        grid[pos.y][pos.x] = TILES.WALL; // Treat as blocked for path check
        
        const pathStillExists = findPath(grid, 1, 1, width - 2, height - 2, true);
        
        if (pathStillExists) {
            // Decide trap type - 15% chance for fake goal if available
            let trapType;
            if (fakeGoalsAdded < maxFakeGoals && Math.random() < 0.15) {
                trapType = TILES.FAKE_GOAL;
                fakeGoalsAdded++;
            } else {
                trapType = regularTraps[Math.floor(Math.random() * regularTraps.length)];
            }
            grid[pos.y][pos.x] = trapType;
            trapsAdded++;
        } else {
            grid[pos.y][pos.x] = originalTile;
        }
    }
    
    return trapsAdded;
}

function createLevel(level) {
    // Clear timer
    if (gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
    }
    
    // Reset level state
    gameState.isMoving = false;
    gameState.lastMoveTime = 0;
    gameState.keysCollected = 0;
    gameState.doorsOpen = [];
    gameState.moves = 0;
    gameState.direction = 'right';
    
    // Generate maze
    const { grid, width, height } = generateMaze(level);
    gameState.grid = grid;
    gameState.gridWidth = width;
    gameState.gridHeight = height;
    
    // Add keys and doors
    const { keys } = addKeysAndDoors(grid, level);
    gameState.totalKeys = keys;
    
    // Add traps for higher levels
    if (level >= 6) {
        addTraps(grid, level);
    }
    
    // SAFETY: Force start tile to be START (never overwritten by traps/keys/doors)
    grid[1][1] = TILES.START;
    // Also ensure goal is correct
    grid[height - 2][width - 2] = TILES.GOAL;
    
    // Set player start position
    gameState.player = { x: 1, y: 1 };
    
    // Calculate timer based on level
    gameState.timer = Math.max(CONFIG.BASE_TIME - (level - 1) * 2, CONFIG.MIN_TIME);
    
    // Render maze
    renderMaze();
    
    // Update HUD
    updateUI();
    
    // Start timer
    startTimer();
}

// ==================== RENDERING ====================

function renderMaze() {
    DOM.maze.innerHTML = '';
    
    // Reset maze container scroll position
    const container = document.getElementById('maze-container');
    if (container) {
        container.scrollLeft = 0;
        container.scrollTop = 0;
    }
    
    DOM.maze.style.gridTemplateColumns = `repeat(${gameState.gridWidth}, ${CONFIG.TILE_SIZE}px)`;
    DOM.maze.style.gridTemplateRows = `repeat(${gameState.gridHeight}, ${CONFIG.TILE_SIZE}px)`;
    DOM.maze.style.width = `${gameState.gridWidth * CONFIG.TILE_SIZE}px`;
    DOM.maze.style.height = `${gameState.gridHeight * CONFIG.TILE_SIZE}px`;
    
    for (let y = 0; y < gameState.gridHeight; y++) {
        for (let x = 0; x < gameState.gridWidth; x++) {
            const tile = document.createElement('div');
            tile.className = 'tile';
            tile.dataset.x = x;
            tile.dataset.y = y;
            
            const cellValue = gameState.grid[y][x];
            
            switch (cellValue) {
                case TILES.WALL:
                    tile.classList.add('wall');
                    break;
                case TILES.START:
                    tile.classList.add('start', 'path');
                    break;
                case TILES.GOAL:
                    tile.classList.add('goal');
                    break;
                case TILES.KEY:
                    tile.classList.add('key');
                    break;
                case TILES.DOOR:
                    tile.classList.add('door');
                    break;
                case TILES.SPIKE:
                    tile.classList.add('spike');
                    break;
                case TILES.FIRE:
                    tile.classList.add('fire');
                    break;
                case TILES.TELEPORT:
                    tile.classList.add('teleport');
                    break;
                case TILES.FAKE_GOAL:
                    tile.classList.add('fake-goal');
                    break;
                default:
                    tile.classList.add('path');
            }
            
            // Check if door should be open
            if (cellValue === TILES.DOOR && gameState.doorsOpen.includes(`${x},${y}`)) {
                tile.classList.add('open');
            }
            
            DOM.maze.appendChild(tile);
        }
    }
    
    // Create player with initial position set inline (avoid invisible flash)
    const player = document.createElement('div');
    player.className = 'player face-right';
    player.id = 'player';
    const offset = (CONFIG.TILE_SIZE - 30) / 2;
    player.style.left = `${gameState.player.x * CONFIG.TILE_SIZE + offset}px`;
    player.style.top = `${gameState.player.y * CONFIG.TILE_SIZE + offset}px`;
    DOM.maze.appendChild(player);
    
    // Update position after render
    requestAnimationFrame(() => {
        updatePlayerPosition(false);
    });
}

function updatePlayerPosition(animate = true) {
    const player = document.getElementById('player');
    if (!player) return;
    
    // Center player on tile (tile is TILE_SIZE, player is 30px wide)
    const offset = (CONFIG.TILE_SIZE - 30) / 2;
    const x = gameState.player.x * CONFIG.TILE_SIZE + offset;
    const y = gameState.player.y * CONFIG.TILE_SIZE + offset;
    
    if (!animate) {
        player.style.transition = 'none';
        // Force reflow to apply transition: none immediately
        void player.offsetWidth;
    } else {
        player.style.transition = 'left 0.12s ease-out, top 0.12s ease-out';
    }
    
    player.style.left = `${x}px`;
    player.style.top = `${y}px`;
    
    // Update direction
    player.classList.remove('face-up', 'face-down', 'face-left', 'face-right');
    if (gameState.direction === 'left') {
        player.classList.add('face-left');
    } else if (gameState.direction === 'up') {
        player.classList.add('face-up');
    } else {
        player.classList.add(`face-${gameState.direction}`);
    }
    
    // Auto-scroll maze container to keep player visible
    scrollToPlayer();
}

function scrollToPlayer() {
    const container = document.getElementById('maze-container');
    if (!container) return;
    
    const playerPxX = gameState.player.x * CONFIG.TILE_SIZE;
    const playerPxY = gameState.player.y * CONFIG.TILE_SIZE;
    
    const containerW = container.clientWidth;
    const containerH = container.clientHeight;
    
    // Center player in container
    const targetScrollX = playerPxX - containerW / 2 + CONFIG.TILE_SIZE / 2;
    const targetScrollY = playerPxY - containerH / 2 + CONFIG.TILE_SIZE / 2;
    
    container.scrollTo({
        left: Math.max(0, targetScrollX),
        top: Math.max(0, targetScrollY),
        behavior: 'smooth'
    });
}

// ==================== UI UPDATES ====================

function updateUI() {
    DOM.hud.level.textContent = gameState.currentLevel;
    DOM.hud.timer.textContent = gameState.timer;
    DOM.hud.score.textContent = gameState.score;
    DOM.hud.keys.textContent = `${gameState.keysCollected}/${gameState.totalKeys}`;
    
    // Highlight keys HUD when player has keys
    if (gameState.keysCollected > 0) {
        document.querySelector('.keys-hud').style.boxShadow = '0 0 25px rgba(255, 215, 0, 0.8), inset 0 0 20px rgba(0, 0, 0, 0.5)';
    } else {
        document.querySelector('.keys-hud').style.boxShadow = '0 0 15px rgba(255, 215, 0, 0.3), inset 0 0 20px rgba(0, 0, 0, 0.5)';
    }
}

function showMessage(text, type = 'error', duration = 1500) {
    DOM.messageBox.textContent = text;
    DOM.messageBox.className = type;
    
    setTimeout(() => {
        DOM.messageBox.classList.add('hidden');
    }, duration);
}

// ==================== TIMER ====================

function startTimer() {
    updateUI();
    
    gameState.timerInterval = setInterval(() => {
        gameState.timer--;
        DOM.hud.timer.textContent = gameState.timer;
        
        // Warning when low
        if (gameState.timer <= 10) {
            DOM.hud.timerItem.classList.add('timer-warning');
        } else {
            DOM.hud.timerItem.classList.remove('timer-warning');
        }
        
        if (gameState.timer <= 0) {
            clearInterval(gameState.timerInterval);
            gameState.gameOverReason = "Time's Up!";
            gameOver();
        }
    }, 1000);
}

// ==================== COLLISION & MOVEMENT ====================

function checkCollision(x, y) {
    // Bounds check
    if (x < 0 || x >= gameState.gridWidth || y < 0 || y >= gameState.gridHeight) {
        return true;
    }
    
    const tile = gameState.grid[y][x];
    
    // Wall collision
    if (tile === TILES.WALL) {
        return true;
    }
    
    // Door collision - allow if player has key
    if (tile === TILES.DOOR && !gameState.doorsOpen.includes(`${x},${y}`)) {
        if (gameState.keysCollected <= 0) {
            showMessage('🔒 Need a Key!', 'error');
            return true;
        }
        // Has key - allow movement
        return false;
    }
    
    return false;
}

function movePlayer(direction) {
    const now = Date.now();
    
    // Cooldown check
    if (now - gameState.lastMoveTime < CONFIG.MOVE_COOLDOWN) {
        return;
    }
    
    // Moving check
    if (gameState.isMoving) {
        return;
    }
    
    // Calculate new position
    let newX = gameState.player.x;
    let newY = gameState.player.y;
    
    switch (direction) {
        case 'up':
            newY--;
            gameState.direction = 'up';
            break;
        case 'down':
            newY++;
            gameState.direction = 'down';
            break;
        case 'left':
            newX--;
            gameState.direction = 'left';
            break;
        case 'right':
            newX++;
            gameState.direction = 'right';
            break;
    }
    
    // Check collision
    if (checkCollision(newX, newY)) {
        updatePlayerPosition(true);
        return;
    }
    
    // Move player
    gameState.isMoving = true;
    gameState.lastMoveTime = now;
    gameState.player.x = newX;
    gameState.player.y = newY;
    gameState.moves++;
    
    updatePlayerPosition(true);
    
    // Check interactions after animation
    setTimeout(() => {
        gameState.isMoving = false;
        checkTrap();
        checkKey();
        checkDoor();
        checkWin();
    }, 120);
}

// ==================== TRAP SYSTEM ====================

function checkTrap() {
    const { x, y } = gameState.player;
    const tile = gameState.grid[y][x];
    
    const player = document.getElementById('player');
    
    switch (tile) {
        case TILES.SPIKE:
            // Spike - restart level
            if (player) player.classList.add('hit');
            showMessage('💀 Spike Trap!', 'error');
            setTimeout(() => {
                restartLevel();
            }, 800);
            break;
            
        case TILES.FIRE:
            // Fire - send back to start
            if (player) player.classList.add('hit');
            gameState.player = { x: 1, y: 1 };
            gameState.direction = 'right';
            showMessage('🔥 Fire! Back to start!', 'error');
            setTimeout(() => {
                updatePlayerPosition(false);
            }, 300);
            break;
            
        case TILES.TELEPORT:
            // Teleport - random position
            teleportPlayer();
            break;
            
        case TILES.FAKE_GOAL:
            // Fake goal - penalty
            if (player) player.classList.add('hit');
            gameState.grid[y][x] = TILES.PATH;
            showMessage('⭐ Fake Goal! -10 seconds!', 'error');
            gameState.timer = Math.max(gameState.timer - 10, 1);
            updateUI();
            renderMaze();
            break;
    }
}

function teleportPlayer() {
    const paths = [];
    
    for (let y = 1; y < gameState.gridHeight - 1; y++) {
        for (let x = 1; x < gameState.gridWidth - 1; x++) {
            const tile = gameState.grid[y][x];
            if (tile === TILES.PATH || tile === TILES.START) {
                paths.push({ x, y });
            }
        }
    }
    
    if (paths.length > 0) {
        const randomPos = paths[Math.floor(Math.random() * paths.length)];
        gameState.player = randomPos;
        showMessage('🌀 Teleported!', 'info');
        setTimeout(() => {
            updatePlayerPosition(false);
        }, 100);
    }
}

// ==================== KEY & DOOR SYSTEM ====================

function checkKey() {
    const { x, y } = gameState.player;
    const tile = gameState.grid[y][x];
    
    if (tile === TILES.KEY) {
        gameState.keysCollected++;
        gameState.grid[y][x] = TILES.PATH;
        showMessage('🔑 Key Collected!', 'success');
        updateUI();
        renderMaze();
    }
}

function checkDoor() {
    const { x, y } = gameState.player;
    const tile = gameState.grid[y][x];
    const doorKey = `${x},${y}`;
    
    // If standing on a closed door and has key, open it
    if (tile === TILES.DOOR && !gameState.doorsOpen.includes(doorKey)) {
        if (gameState.keysCollected > 0) {
            gameState.keysCollected--;
            gameState.doorsOpen.push(doorKey);
            showMessage('🚪 Door Opened!', 'success');
            updateUI();
            renderMaze();
        }
    }
}

// ==================== WIN CONDITION ====================

function checkWin() {
    const { x, y } = gameState.player;
    const tile = gameState.grid[y][x];
    
    if (tile === TILES.GOAL) {
        // Level complete!
        clearInterval(gameState.timerInterval);
        addScore();
        
        if (gameState.currentLevel >= CONFIG.MAX_LEVELS) {
            // Game complete!
            showVictory();
        } else {
            showLevelComplete();
        }
    }
}

// ==================== SCORE SYSTEM ====================

function addScore() {
    const timeBonus = gameState.timer * CONFIG.TIME_BONUS_MULTIPLIER;
    
    // Calculate moves bonus (fewer moves = higher bonus)
    const level = gameState.currentLevel;
    const expectedMoves = (gameState.gridWidth + gameState.gridHeight) * 2;
    const movesRatio = Math.max(0, expectedMoves / Math.max(gameState.moves, 1));
    const movesBonus = Math.floor(CONFIG.MOVES_BONUS_BASE * Math.min(movesRatio, 2));
    
    const levelScore = CONFIG.POINTS_PER_LEVEL + timeBonus + movesBonus;
    gameState.score += levelScore;
    
    // Update stats display
    DOM.stats.timeBonus.textContent = timeBonus;
    DOM.stats.movesBonus.textContent = movesBonus;
    DOM.stats.levelScore.textContent = levelScore;
    DOM.stats.totalScore.textContent = gameState.score;
    DOM.stats.levelBadge.textContent = gameState.currentLevel;
}

// ==================== GAME STATES ====================

function showScreen(screenName) {
    Object.values(DOM.screens).forEach(screen => screen.classList.remove('active'));
    DOM.screens[screenName].classList.add('active');
}

function initGame() {
    // Event listeners
    DOM.buttons.start.addEventListener('click', startGame);
    DOM.buttons.nextLevel.addEventListener('click', nextLevel);
    DOM.buttons.restart.addEventListener('click', restartGame);
    DOM.buttons.playAgain.addEventListener('click', restartGame);
    
    // Keyboard controls
    document.addEventListener('keydown', handleKeyDown);
    
    // Mobile controls
    document.querySelectorAll('.control-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            movePlayer(btn.dataset.direction);
        });
        btn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            movePlayer(btn.dataset.direction);
        });
    });
    
    // Hint button
    DOM.buttons.hint.addEventListener('click', showHint);
    DOM.buttons.hint.addEventListener('touchstart', (e) => {
        e.preventDefault();
        showHint();
    });
    
    // Restart level button
    DOM.buttons.restartLevel.addEventListener('click', () => {
        createLevel(gameState.currentLevel);
    });
    DOM.buttons.restartLevel.addEventListener('touchstart', (e) => {
        e.preventDefault();
        createLevel(gameState.currentLevel);
    });
    
    showScreen('start');
}

function showHint() {
    if (gameState.hintsRemaining <= 0 || gameState.hintActive) return;
    
    gameState.hintsRemaining--;
    gameState.hintActive = true;
    DOM.buttons.hint.textContent = `💡 HINT (${gameState.hintsRemaining})`;
    
    if (gameState.hintsRemaining <= 0) {
        DOM.buttons.hint.disabled = true;
    }
    
    // Find next target: nearest key, or door if has key, or goal
    const { x: px, y: py } = gameState.player;
    let target = null;
    
    if (gameState.keysCollected > 0) {
        // Look for nearest closed door
        let nearestDoor = null;
        let minDist = Infinity;
        for (let y = 0; y < gameState.gridHeight; y++) {
            for (let x = 0; x < gameState.gridWidth; x++) {
                if (gameState.grid[y][x] === TILES.DOOR && 
                    !gameState.doorsOpen.includes(`${x},${y}`)) {
                    const dist = Math.abs(x - px) + Math.abs(y - py);
                    if (dist < minDist) {
                        minDist = dist;
                        nearestDoor = { x, y };
                    }
                }
            }
        }
        target = nearestDoor;
    }
    
    // If no door target, find nearest key
    if (!target) {
        let nearestKey = null;
        let minDist = Infinity;
        for (let y = 0; y < gameState.gridHeight; y++) {
            for (let x = 0; x < gameState.gridWidth; x++) {
                if (gameState.grid[y][x] === TILES.KEY) {
                    const dist = Math.abs(x - px) + Math.abs(y - py);
                    if (dist < minDist) {
                        minDist = dist;
                        nearestKey = { x, y };
                    }
                }
            }
        }
        target = nearestKey;
    }
    
    // Default to goal
    if (!target) {
        target = { x: gameState.gridWidth - 2, y: gameState.gridHeight - 2 };
    }
    
    // Find path
    const tempGrid = gameState.grid.map(row => row.slice());
    // Treat opened doors as paths
    gameState.doorsOpen.forEach(key => {
        const [x, y] = key.split(',').map(Number);
        tempGrid[y][x] = TILES.PATH;
    });
    
    const path = findPath(tempGrid, px, py, target.x, target.y, false);
    
    if (path && path.length > 1) {
        // Highlight path tiles (skip first - player position)
        const pathToShow = path.slice(1, Math.min(path.length, 8)); // Show next 7 steps
        const tiles = DOM.maze.querySelectorAll('.tile');
        
        pathToShow.forEach(p => {
            const tile = DOM.maze.querySelector(`[data-x="${p.x}"][data-y="${p.y}"]`);
            if (tile) tile.classList.add('hint-path');
        });
        
        showMessage('💡 Path Revealed!', 'success', CONFIG.HINT_DURATION);
        
        setTimeout(() => {
            DOM.maze.querySelectorAll('.hint-path').forEach(t => t.classList.remove('hint-path'));
            gameState.hintActive = false;
        }, CONFIG.HINT_DURATION);
    } else {
        gameState.hintActive = false;
        showMessage('No path found!', 'error');
    }
}

function startGame() {
    gameState.currentLevel = 1;
    gameState.score = 0;
    gameState.hintsRemaining = 3;
    DOM.buttons.hint.textContent = `💡 HINT (${gameState.hintsRemaining})`;
    DOM.buttons.hint.disabled = false;
    createLevel(gameState.currentLevel);
    showScreen('game');
}

function restartLevel() {
    DOM.stats.failReason.textContent = gameState.gameOverReason || 'Level Failed!';
    DOM.stats.finalScore.textContent = gameState.score;
    DOM.stats.levelsCompleted.textContent = gameState.currentLevel - 1;
    showScreen('gameOver');
}

function gameOver() {
    DOM.stats.failReason.textContent = gameState.gameOverReason;
    DOM.stats.finalScore.textContent = gameState.score;
    DOM.stats.levelsCompleted.textContent = gameState.currentLevel - 1;
    showScreen('gameOver');
}

function restartGame() {
    if (gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
    }
    gameState.score = 0;
    gameState.currentLevel = 1;
    gameState.hintsRemaining = 3;
    DOM.buttons.hint.textContent = `💡 HINT (${gameState.hintsRemaining})`;
    DOM.buttons.hint.disabled = false;
    createLevel(gameState.currentLevel);
    showScreen('game');
}

function nextLevel() {
    gameState.currentLevel++;
    // Reward: gain 1 hint every 5 levels
    if (gameState.currentLevel % 5 === 0 && gameState.hintsRemaining < 5) {
        gameState.hintsRemaining++;
        DOM.buttons.hint.textContent = `💡 HINT (${gameState.hintsRemaining})`;
        DOM.buttons.hint.disabled = false;
        showMessage('🎁 Bonus Hint Earned!', 'success');
    }
    createLevel(gameState.currentLevel);
    showScreen('game');
}

function showLevelComplete() {
    showScreen('levelComplete');
}

function showVictory() {
    DOM.stats.victoryScore.textContent = gameState.score;
    showScreen('victory');
}

// ==================== INPUT HANDLING ====================

function handleKeyDown(e) {
    if (!DOM.screens.game.classList.contains('active')) return;
    
    let direction = null;
    
    switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
            direction = 'up';
            break;
        case 'ArrowDown':
        case 's':
        case 'S':
            direction = 'down';
            break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
            direction = 'left';
            break;
        case 'ArrowRight':
        case 'd':
        case 'D':
            direction = 'right';
            break;
    }
    
    if (direction) {
        e.preventDefault();
        movePlayer(direction);
    }
}

// ==================== INITIALIZE ====================
document.addEventListener('DOMContentLoaded', initGame);
