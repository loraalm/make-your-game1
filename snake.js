(function () {
    // PERFECT MOBILE VIEWPORT FIX
    let vh = 0;
    window.addEventListener('resize', () => {
        const newVh = window.innerHeight * 0.01;
        if (newVh !== vh) {
            vh = newVh;
            document.documentElement.style.setProperty('--vh', `${vh}px`);
        }
    });
    // Initial call
    vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty('--vh', `${vh}px`);
})();

// Game configuration - PERFECT RESPONSIVE
const CONFIG = {
    rows: 20,
    cols: 20,
    maxLives: 3,
    initialLives: 3,
    maxBoardSize: 500  // Max board size in pixels
};

// Game state - ✅ FIXED: Better default speed
let board, gameState = {
    snakeX: 0,
    snakeY: 0,
    velocityX: 0,
    velocityY: 0,
    snakeBody: [],
    foodX: 0,
    foodY: 0,
    gameOver: false,
    paused: false,
    resumeCountdownActive: false,
    gameStarted: false,
    score: 0,
    highScore: 0,
    lives: CONFIG.initialLives,
    gameTime: 0,
    gameSpeed: 150,  // ✅ FIXED: Perfect "normal" speed
    blockSize: 25  // Will be calculated dynamically
};

// Performance tracking
let animationFrameId = null;
let lastFrameTime = 0;
let accumulatedTime = 0;
let fpsFrameCount = 0;
let fpsLastSampleTime = 0;
let lastRenderTime = 0;

// DOM elements cache
let domElements = {};

// Touch controls
let touchStartX = 0;
let touchStartY = 0;

// Prevent ALL scrolling
document.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
    }
}, true);

document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

window.onload = function () {
    board = document.getElementById("board");
    initDomElements();
    updateBlockSize();  // ✅ Calculate responsive size FIRST
    initGame();
    setupEventListeners();
    renderGame(); // Initial render
};

function initDomElements() {
    domElements = {
        score: document.getElementById("score"),
        lives: document.getElementById("lives"),
        timer: document.getElementById("timer"),
        highScore: document.getElementById("highScore"),
        fpsCounter: document.getElementById("fpsCounter")
    };
}

function initGame() {
    if (localStorage.getItem("snakeHighScore")) {
        gameState.highScore = parseInt(localStorage.getItem("snakeHighScore"));
        domElements.highScore.textContent = gameState.highScore;
    }
    changeSpeed(); // ✅ FIXED: Set initial speed properly
    updateDisplay();
}

function setupEventListeners() {
    window.addEventListener("resize", () => {
        updateBlockSize();
        if (gameState.gameStarted && !gameState.gameOver) {
            renderGame();
        }
    });

    document.getElementById("startButton").addEventListener("click", startGame);
    document.getElementById("restartButton").addEventListener("click", restartGame);
    document.getElementById("speed").addEventListener("change", changeSpeed);

    // Keyboard controls
    document.addEventListener("keydown", handleKeyDown);

    // Touch controls
    board.addEventListener("touchstart", handleTouchStart, { passive: false });
    board.addEventListener("touchend", handleTouchEnd, { passive: false });
}

// ✅ PERFECT RESPONSIVE SIZING
function updateBlockSize() {
    const containerWidth = Math.min(window.innerWidth - 40, CONFIG.maxBoardSize);
    const containerHeight = Math.min(window.innerHeight - 200, CONFIG.maxBoardSize);
    const maxSize = Math.min(containerWidth, containerHeight);

    CONFIG.blockSize = Math.floor(maxSize / Math.max(CONFIG.rows, CONFIG.cols));

    // Minimum block size for readability
    if (CONFIG.blockSize < 15) CONFIG.blockSize = 15;

    // Update board dimensions
    board.style.width = (CONFIG.cols * CONFIG.blockSize) + "px";
    board.style.height = (CONFIG.rows * CONFIG.blockSize) + "px";

    // Update grid size CSS variable
    document.documentElement.style.setProperty('--grid-size', CONFIG.blockSize + 'px');
}

function startGame() {
    resetGameState();
    hideOverlays();
    startCountdown(() => {
        gameState.gameStarted = true;
        gameState.gameTime = 0;
        lastFrameTime = 0;
        accumulatedTime = 0;
        animationFrameId = requestAnimationFrame(gameLoop);
    });
}

function restartGame() {
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    startGame();
}

function resetGameState() {
    Object.assign(gameState, {
        snakeX: CONFIG.blockSize * 5,
        snakeY: CONFIG.blockSize * 5,
        velocityX: 0,
        velocityY: 0,
        snakeBody: [],
        score: 0,
        lives: CONFIG.initialLives,
        gameOver: false,
        paused: false,
        resumeCountdownActive: false,
        gameStarted: false,
        gameTime: 0
    });
    placeFood();
    updateDisplay();
}

function hideOverlays() {
    document.getElementById("gameOverlay").style.display = "none";
    document.getElementById("pauseIndicator").style.display = "none";
}

function startCountdown(callback) {
    const overlay = document.getElementById("countdownOverlay");
    const numberEl = document.getElementById("countdownNumber");
    let count = 3;

    overlay.style.display = "flex";
    numberEl.textContent = count;

    const interval = setInterval(() => {
        count--;
        if (count > 0) {
            numberEl.style.animation = "none";
            numberEl.offsetWidth; // Trigger reflow
            numberEl.style.animation = "";
            numberEl.textContent = count;
        } else {
            clearInterval(interval);
            overlay.style.display = "none";
            callback();
        }
    }, 800);
}

// ✅ FIXED: PERFECT 60 FPS GAME LOOP
function gameLoop(timestamp) {
    if (!gameState.gameStarted || gameState.gameOver) {
        animationFrameId = null;
        return;
    }

    if (!lastFrameTime) lastFrameTime = timestamp;

    const deltaTime = Math.min(timestamp - lastFrameTime, 100); // Cap deltaTime to prevent spiral of death
    lastFrameTime = timestamp;

    updateFpsCounter(timestamp);

    if (!gameState.paused) {
        // ✅ FIXED: Proper fixed timestep - ONE update max per frame
        accumulatedTime += deltaTime;

        if (accumulatedTime >= gameState.gameSpeed) {
            updateSnake();
            accumulatedTime -= gameState.gameSpeed;

            // ✅ FIXED: Timer increments by gameSpeed intervals only
            gameState.gameTime += gameState.gameSpeed;
            updateTimerDisplay();
        }
    }

    renderGame();
    animationFrameId = requestAnimationFrame(gameLoop);
}

function updateSnake() {
    // Do not advance body/collision checks until player picks a direction.
    if (gameState.velocityX === 0 && gameState.velocityY === 0) {
        return;
    }

    // Eat food
    if (gameState.snakeX === gameState.foodX && gameState.snakeY === gameState.foodY) {
        gameState.snakeBody.push([gameState.foodX, gameState.foodY]);
        gameState.score++;
        placeFood();
        updateDisplay();
    }

    // Move body
    for (let i = gameState.snakeBody.length - 1; i > 0; i--) {
        gameState.snakeBody[i] = gameState.snakeBody[i - 1];
    }
    if (gameState.snakeBody.length) {
        gameState.snakeBody[0] = [gameState.snakeX, gameState.snakeY];
    }

    // Move head
    gameState.snakeX += gameState.velocityX * CONFIG.blockSize;
    gameState.snakeY += gameState.velocityY * CONFIG.blockSize;

    // Collisions
    if (gameState.snakeX < 0 || gameState.snakeX >= CONFIG.cols * CONFIG.blockSize ||
        gameState.snakeY < 0 || gameState.snakeY >= CONFIG.rows * CONFIG.blockSize) {
        loseLife();
        return;
    }

    for (let i = 0; i < gameState.snakeBody.length; i++) {
        if (gameState.snakeX === gameState.snakeBody[i][0] && gameState.snakeY === gameState.snakeBody[i][1]) {
            loseLife();
            return;
        }
    }
}

function loseLife() {
    gameState.lives--;
    updateDisplay();

    if (gameState.lives <= 0) {
        endGame();
    } else {
        // Respawn with the same length after life loss.
        const preservedLength = gameState.snakeBody.length;
        const headCol = 5;
        const headRow = 5;
        const totalCells = CONFIG.rows * CONFIG.cols;
        const headIndex = headRow * CONFIG.cols + headCol;

        gameState.snakeX = headCol * CONFIG.blockSize;
        gameState.snakeY = headRow * CONFIG.blockSize;
        gameState.velocityX = 0;
        gameState.velocityY = 0;

        gameState.snakeBody = [];
        for (let i = 0; i < preservedLength; i++) {
            const cellIndex = (headIndex - (i + 1) + totalCells) % totalCells;
            const col = cellIndex % CONFIG.cols;
            const row = Math.floor(cellIndex / CONFIG.cols);
            gameState.snakeBody.push([col * CONFIG.blockSize, row * CONFIG.blockSize]);
        }

        placeFood();
    }
}

function endGame() {
    gameState.gameOver = true;
    gameState.gameStarted = false;

    if (gameState.score > gameState.highScore) {
        gameState.highScore = gameState.score;
        domElements.highScore.textContent = gameState.highScore;
        localStorage.setItem("snakeHighScore", gameState.highScore);
    }

    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }

    document.getElementById("overlayTitle").textContent = "Game Over!";
    document.getElementById("overlayMessage").textContent = `Final Score: ${gameState.score}`;
    document.getElementById("startButton").textContent = "Play Again";
    document.getElementById("gameOverlay").style.display = "flex";
}

function renderGame() {
    if (performance.now() - lastRenderTime < 16) return;
    const boardHtml = createBoardElements();
    board.innerHTML = boardHtml;
    lastRenderTime = performance.now();
}

// ✅ RESPONSIVE ELEMENTS
function createBoardElements() {
    let html = '';

    // Food
    html += `<div class="food" style="left:${gameState.foodX}px;top:${gameState.foodY}px;width:${CONFIG.blockSize}px;height:${CONFIG.blockSize}px;"></div>`;

    // Snake head
    html += `<div class="snake-segment head" style="left:${gameState.snakeX}px;top:${gameState.snakeY}px;width:${CONFIG.blockSize}px;height:${CONFIG.blockSize}px;"></div>`;

    // Snake body
    gameState.snakeBody.forEach((segment) => {
        html += `<div class="snake-segment body" style="left:${segment[0]}px;top:${segment[1]}px;width:${CONFIG.blockSize}px;height:${CONFIG.blockSize}px;"></div>`;
    });

    return html;
}

function updateDisplay() {
    domElements.score.textContent = gameState.score;
    domElements.lives.textContent = gameState.lives;
    domElements.highScore.textContent = gameState.highScore;
}

function updateTimerDisplay() {
    // ✅ FIXED: Only shows whole seconds, increments smoothly
    const totalSeconds = Math.floor(gameState.gameTime / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    domElements.timer.textContent =
        `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function updateFpsCounter(timestamp) {
    fpsFrameCount++;
    if (fpsLastSampleTime === 0) {
        fpsLastSampleTime = timestamp;
        return;
    }

    const elapsed = timestamp - fpsLastSampleTime;
    if (elapsed >= 1000) {
        const fps = Math.round((fpsFrameCount * 1000) / elapsed);
        domElements.fpsCounter.textContent = fps;
        fpsFrameCount = 0;
        fpsLastSampleTime = timestamp;
    }
}

function handleKeyDown(e) {
    if (!gameState.gameStarted || gameState.gameOver) return;

    switch (e.code) {
        case "ArrowUp":
            if (gameState.velocityY !== 1) {
                gameState.velocityX = 0;
                gameState.velocityY = -1;
            }
            break;
        case "ArrowDown":
            if (gameState.velocityY !== -1) {
                gameState.velocityX = 0;
                gameState.velocityY = 1;
            }
            break;
        case "ArrowLeft":
            if (gameState.velocityX !== 1) {
                gameState.velocityX = -1;
                gameState.velocityY = 0;
            }
            break;
        case "ArrowRight":
            if (gameState.velocityX !== -1) {
                gameState.velocityX = 1;
                gameState.velocityY = 0;
            }
            break;
        case "Escape":
            e.preventDefault();
            togglePause();
            break;
        case "Space":
            if (gameState.paused) restartGame();
            break;
    }
}

function togglePause() {
    const pauseIndicator = document.getElementById("pauseIndicator");

    if (!gameState.paused) {
        gameState.paused = true;
        gameState.resumeCountdownActive = false;
        pauseIndicator.style.display = "flex";
    } else {
        if (gameState.resumeCountdownActive) return;

        gameState.resumeCountdownActive = true;
        pauseIndicator.style.display = "none";
        // Run countdown before resuming
        startCountdown(() => {
            // Resume game only after countdown ends
            gameState.paused = false;
            gameState.resumeCountdownActive = false;
            lastFrameTime = 0;
        });
    }
}


function placeFood() {
    gameState.foodX = Math.floor(Math.random() * CONFIG.cols) * CONFIG.blockSize;
    gameState.foodY = Math.floor(Math.random() * CONFIG.rows) * CONFIG.blockSize;

    // Avoid snake body
    for (let i = 0; i < gameState.snakeBody.length; i++) {
        if (gameState.foodX === gameState.snakeBody[i][0] && gameState.foodY === gameState.snakeBody[i][1]) {
            placeFood();
            return;
        }
    }
}

// ✅ FIXED: Perfect speed progression
function changeSpeed() {
    const speedValue = document.getElementById("speed").value;
    const speeds = {
        slow: 200,    // Very relaxed
        normal: 150,  // ✅ Perfect classic Snake speed
        fast: 100,    // Challenging
        insane: 60    // Crazy fast!
    };
    gameState.gameSpeed = speeds[speedValue] || 150;
}

function handleTouchStart(e) {
    e.preventDefault();
    const touch = e.touches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
}

function handleTouchEnd(e) {
    e.preventDefault();
    if (!touchStartX || !touchStartY) return;

    const touch = e.changedTouches[0];
    const diffX = touchStartX - touch.clientX;
    const diffY = touchStartY - touch.clientY;

    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 30) {
        if (diffX > 0 && gameState.velocityX !== 1) {
            gameState.velocityX = -1; gameState.velocityY = 0;
        } else if (diffX < 0 && gameState.velocityX !== -1) {
            gameState.velocityX = 1; gameState.velocityY = 0;
        }
    } else if (Math.abs(diffY) > 30) {
        if (diffY > 0 && gameState.velocityY !== 1) {
            gameState.velocityX = 0; gameState.velocityY = -1;
        } else if (diffY < 0 && gameState.velocityY !== -1) {
            gameState.velocityX = 0; gameState.velocityY = 1;
        }
    }

    touchStartX = 0;
    touchStartY = 0;
}